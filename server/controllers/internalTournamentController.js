import { calculateInterTeamPersonalStandings } from '../services/interTeamScore.js';
import { notifyTournament } from '../services/tournamentLive.js';
import { createRoundTimer, stopRoundTimer } from '../services/roundTimer.js';
import { planRoundPairingEdit } from '../services/roundPairings.js';
import asyncHandler from "express-async-handler";
import Tournament from "../models/tournamentModel.js";
import Team from "../models/teamModel.js";
import Player from "../models/playerModel.js";
import {
  calculateStandings,
  generatePairings,
  validateScore,
  SWISS_POLICY,
} from "../services/swiss.js";
import { withRosterLocks } from "../services/rosterLock.js";
import { openInternalPracticeFilter, ensureOpenTournamentIndex } from '../services/openInternalTournament.js';

export const ENGINE = "swiss-v1";
// One explicit, ongoing competition cycle. It does not advance with the date or
// badge Season. A future admin reset can open a new key without deleting history.
export const COMPETITION_YEAR = "stage-a-initial";
const fail = (statusCode, message, code) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  if (code) error.code = code;
  throw error;
};
const validId = (value) =>
  typeof value === "string" && /^[a-f\d]{24}$/i.test(value);
const snapshot = (player) => ({
  player: player._id,
  nameSnapshot: `${player.firstName} ${player.lastName}`,
  citySnapshot: player.city || "",
});
export const serialize = (tournament) => ({
  ...tournament.toJSON(),
  nextRoundParticipantIds: (tournament.nextRoundParticipantIds ?? tournament.playerParticipants.map(p => p.player)).map(String),
  standings:
    tournament.phase === "completed"
      ? tournament.finalStandings
      : calculateStandings(tournament.playerParticipants, tournament.rounds),
});
async function load(req) {
  if (!validId(req.params.id)) fail(404, "טורניר לא נמצא");
  const tournament = await Tournament.findOne({
    _id: req.params.id,
    engineVersion: ENGINE,
    type: req.clubSwiss ? "quarterly" : "team_internal",
  });
  if (!tournament) fail(404, "טורניר לא נמצא");
  return tournament;
}
function operational(req, tournament) {
  if (
    req.user.role === "judge" &&
    (tournament.source !== "live" ||
      !["setup", "running"].includes(tournament.phase) ||
      tournament.status === "completed")
  )
    fail(403, "שופטים רשאים להפעיל טורנירים חיים בלבד");
  if (tournament.phase === "completed") fail(409, "טורניר שהסתיים אינו ניתן לעריכה");
}
function revision(req, tournament) {
  operational(req, tournament);
  if (
    !Number.isInteger(req.body.expectedRevision) ||
    req.body.expectedRevision < 0
  )
    fail(400, "יש לשלוח את גרסת הטורניר");
  if (tournament.revision !== req.body.expectedRevision)
    fail(
      409,
      "הטורניר עודכן על ידי איש צוות אחר. בדקו את המצב החדש ונסו שוב",
      "STALE_REVISION",
    );
  if (tournament.phase === "completed")
    fail(409, "טורניר שהסתיים אינו ניתן לעריכה");
}
async function commit(req, updates) {
  const tournament = await Tournament.findOneAndUpdate(
    {
      _id: req.params.id,
      engineVersion: ENGINE,
      type: req.clubSwiss ? "quarterly" : "team_internal",
      revision: req.body.expectedRevision,
      phase: { $ne: "completed" },
    },
    { $set: updates, $inc: { revision: 1 } },
    { new: true, runValidators: true },
  );
  if (!tournament)
    fail(409, "הטורניר עודכן במקביל. בדקו את המצב החדש ונסו שוב", "STALE_REVISION");
  notifyTournament(req, tournament);
  return serialize(tournament);
}
function base(team, participants, req, source) {
  const date = req.body.date ? new Date(req.body.date) : new Date();
  if (
    Number.isNaN(date.getTime()) ||
    (source === "historical" && date > new Date())
  )
    fail(400, "יש לבחור תאריך היסטורי חוקי");
  if (req.body.title !== undefined && typeof req.body.title !== "string")
    fail(400, "שם טורניר לא חוקי");
  const practiceOnly = source === "live" && req.body.practiceOnly === true;
  const defaultTitle = source === "historical"
    ? `טורניר פנימי — ${team.name}`
    : `${practiceOnly ? "אימון ללא ניקוד" : "אימון"} – ${team.name}`;
  return {
    practiceOnly,
    title: req.body.title?.trim() || defaultTitle,
    description: `טורניר All Stars פנימי של ${team.name}`,
    date,
    registrationDeadline: date,
    location: team.name,
    image: team.toJSON().logo || "",
    maxParticipants: 128,
    currentParticipants: participants.length,
    type: "team_internal",
    engineVersion: ENGINE,
    scoringPolicy: SWISS_POLICY,
    team: team._id,
    teamNameSnapshot: team.name,
    teamLogoSnapshot: team.toJSON().logo,
    competitionYear: COMPETITION_YEAR,
    source,
    phase: "setup",
    status: "upcoming",
    playerParticipants: participants,
    nextRoundParticipantIds: participants.map(p => p.player),
    createdBy: req.user._id,
  };
}
export const createInternalTournament = asyncHandler(async (req, res) => {
  if (!validId(req.body.teamId)) fail(400, "יש לבחור נבחרת");
  if (req.body.practiceOnly !== undefined && typeof req.body.practiceOnly !== "boolean")
    fail(400, "סוג הטורניר אינו תקין");
  const requireAssignedTeacher = req.body.practiceOnly === true && req.user.role === "judge";
  if (requireAssignedTeacher && !await Team.exists({ _id: req.body.teamId, teacher: req.user._id }))
    fail(403, "ניתן לפתוח טורניר אימון רק לנבחרת שלך");
  // Never accept creates before the database's unique constraint is ready.
  await ensureOpenTournamentIndex(Tournament);
  const existing = () => Tournament.findOne({ ...openInternalPracticeFilter(req.body.practiceOnly === true), team: req.body.teamId });
  const recover = (tournament) => res.status(409).json({
    code: 'OPEN_INTERNAL_TOURNAMENT',
    message: 'כבר קיים טורניר אימון מאותו סוג. אפשר להמשיך בו.',
    existingTournamentId: tournament.id,
  });
  for (let attempt = 0; attempt < 40; attempt++) {
    const open = await existing();
    if (open) return recover(open);
    try {
      const created = await withRosterLocks([req.body.teamId], async () => {
        const open = await existing();
        if (open) return { existing: open };
        const team = await Team.findById(req.body.teamId);
        if (!team?.isActive) fail(400, "נבחרת פעילה נדרשת לפתיחת טורניר");
        if (requireAssignedTeacher && String(team.teacher) !== String(req.user._id))
          fail(403, "ניתן לפתוח טורניר אימון רק לנבחרת שלך");
        const players = await Player.find({
          team: team._id,
          playerType: "team",
          isActive: true,
        }).sort({ firstName: 1, lastName: 1, _id: 1 });
        if (players.length < 2 || players.length > 128)
          fail(400, "נדרשים בין 2 ל-128 ילדים פעילים בנבחרת");
        return { created: await Tournament.create(base(team, players.map(snapshot), req, "live")) };
      });
      if (created.existing) return recover(created.existing);
      return res.status(201).json(serialize(created.created));
    } catch (error) {
      if (error.code !== 11000 && error.statusCode !== 409) throw error;
      const open = await existing();
      if (open) return recover(open);
      if (attempt === 39) throw error;
      // A concurrent roster/create lock may be acquired before its event exists.
      await new Promise(resolve => setTimeout(resolve, 25));
    }
  }
});
export const getInternalTournaments = asyncHandler(async (req, res) => {
  const query = { engineVersion: ENGINE };
  if (req.query.teamId) {
    if (!validId(req.query.teamId)) fail(400, "נבחרת לא חוקית");
    query.team = req.query.teamId;
  }
  const tournaments = await Tournament.find(query)
    .select(
      "title date team teamNameSnapshot status phase source practiceOnly revision currentParticipants competitionYear",
    )
    .sort({ date: -1 });
  res.json(tournaments);
});
export const getInternalTournament = asyncHandler(async (req, res) =>
  res.json(serialize(await load(req))),
);
export const changeInternalParticipants = asyncHandler(async (req, res) => {
  const tournament = await load(req);
  revision(req, tournament);
  if (tournament.source !== "live" || !["setup", "running"].includes(tournament.phase))
    fail(409, "ניתן לשנות משתתפים בטורניר חי בלבד");
  if (req.clubSwiss) {
    const { playerIds } = req.body;
    if (!Array.isArray(playerIds) || playerIds.length < 2 ||
        !playerIds.every(validId) || new Set(playerIds).size !== playerIds.length)
      fail(400, "יש לבחור לפחות שני שחקנים ייחודיים");
    // A registered club player may be omitted from NEXT round, but only
    // registered eligible Players can be added to it.
    const registered = new Set([
      ...tournament.clubRegistrations.map(p => String(p.player)),
      ...tournament.playerParticipants.map(p => String(p.player)),
    ]);
    if (playerIds.some(id => !registered.has(id)))
      fail(400, "ניתן לבחור רק שחקנים הרשומים לטורניר");
    const players = await Player.find({
      _id: { $in: playerIds }, playerType: { $in: ["quarterly", "team"] }, isActive: true,
    });
    if (players.length !== playerIds.length)
      fail(400, "ניתן לבחור רק שחקנים פעילים");
    return res.json(await commit(req, {
      nextRoundParticipantIds: playerIds,
    }));
  }
  const { playerIds } = req.body;
  if (
    !Array.isArray(playerIds) ||
    playerIds.length < 2 ||
    playerIds.length > 128 ||
    !playerIds.every(validId) ||
    new Set(playerIds).size !== playerIds.length
  )
    fail(400, "יש לבחור לפחות שני משתתפים ייחודיים");
  const output = await withRosterLocks([tournament.team], async () => {
    const players = await Player.find({
      _id: { $in: playerIds },
      team: tournament.team,
      playerType: "team",
      isActive: true,
    }).sort({ firstName: 1, lastName: 1, _id: 1 });
    if (players.length !== playerIds.length)
      fail(400, "ניתן לבחור רק ילדים פעילים מהנבחרת");
    return commit(req, {
      playerParticipants: [
        ...tournament.playerParticipants.map(p => p.toObject()),
        ...players.filter(p => !tournament.playerParticipants.some(row => String(row.player) === p.id)).map(snapshot),
      ],
      nextRoundParticipantIds: players.map(p => p._id),
      currentParticipants: players.length,
    });
  });
  res.json(output);
});
export const pairRound = asyncHandler(async (req, res) => {
  const tournament = await load(req);
  revision(req, tournament);
  if (tournament.rounds.length >= 16) fail(400, "ניתן לקיים עד 16 סיבובים");
  let matches;
  try {
    matches = generatePairings(
      tournament.playerParticipants,
      tournament.rounds,
      req.app.get('tournamentRandom'),
      tournament.nextRoundParticipantIds ?? tournament.playerParticipants.map(p => p.player),
    );
  } catch (error) {
    fail(400, error.message);
  }
  const previousTimer = tournament.roundTimers?.get(String(tournament.rounds.length));
  const now = new Date();
  const round = {
    number: tournament.rounds.length + 1,
    matches,
    createdAt: now,
    createdBy: req.user._id,
  };
  res.json(
    await commit(req, {
      phase: "running",
      rounds: [...tournament.rounds.map(r => r.toObject()), round],
      [`roundTimers.${round.number}`]: createRoundTimer(previousTimer?.durationSeconds),
      ...(previousTimer?.status === 'running'
        ? { [`roundTimers.${round.number - 1}`]: stopRoundTimer(previousTimer, now) }
        : {}),
    }),
  );
});
export const editRoundPairings = asyncHandler(async (req, res) => {
  const tournament = await load(req);
  revision(req, tournament);
  if (tournament.source !== 'live' || tournament.phase !== 'running' ||
      tournament.status === 'completed')
    fail(409, 'ניתן לערוך צימודים רק בטורניר חי');
  const latest = tournament.rounds.at(-1);
  if (!latest || latest.number !== Number(req.params.roundNumber))
    fail(409, 'ניתן לערוך רק את הסבב האחרון');
  const snapshot = latest.toObject();
  let plan;
  try {
    plan = planRoundPairingEdit(snapshot, req.body.matches, req.body.clearResults === true);
  } catch (error) {
    fail(error.code === 'RESULTS_REQUIRE_CLEAR' ? 409 : 400, error.message, error.code);
  }
  if (!plan.changed) return res.json(serialize(tournament));
  const rounds = tournament.rounds.map(round => round.toObject());
  rounds[rounds.length - 1] = { ...snapshot, matches: plan.matches };
  const invalidatedRounds = tournament.invalidatedRounds.map(entry => entry.toObject());
  if (plan.clearedResults)
    invalidatedRounds.push({
      invalidatedAt: new Date(), invalidatedBy: req.user._id,
      reason: `Pairing edit to round ${latest.number}; cleared ${plan.clearedResults} result(s)`,
      rounds: [snapshot],
    });
  return res.json(await commit(req, { rounds, invalidatedRounds }));
});

export const cancelLatestRound = asyncHandler(async (req, res) => {
  const tournament = await load(req);
  revision(req, tournament);
  if (tournament.source !== 'live' || tournament.phase !== 'running' || tournament.status === 'completed')
    fail(409, 'ניתן לבטל סיבוב רק בטורניר חי');
  const latest = tournament.rounds.at(-1);
  if (!latest || latest.number !== Number(req.params.roundNumber))
    fail(409, 'ניתן לבטל רק את הסיבוב האחרון');
  res.json(await commit(req, {
    phase: 'running',
    rounds: tournament.rounds.slice(0, -1).map(round => round.toObject()),
    invalidatedRounds: [
      ...tournament.invalidatedRounds.map(entry => entry.toObject()),
      { invalidatedAt: new Date(), invalidatedBy: req.user._id, reason: `Cancelled round ${latest.number}`, rounds: [latest.toObject()] },
    ],
  }));
});
export const enterMatchResult = asyncHandler(async (req, res) => {
  const tournament = await load(req);
  operational(req, tournament);
  const roundIndex = tournament.rounds.findIndex(
    (r) => r.number === Number(req.params.roundNumber),
  );
  const round = tournament.rounds[roundIndex];
  const match = round?.matches.id(req.params.matchId);
  if (!match) fail(404, "משחק לא נמצא");
  if (req.body.expectedResultRevision !== undefined && req.body.expectedResultRevision !== (match.resultRevision || 0))
    fail(409, "התוצאה עודכנה במקביל. בדקו את התוצאה האחרונה לפני ניסיון נוסף", "STALE_RESULT");
  if (!match.player2) fail(400, "תוצאת Bye נקבעת אוטומטית");
  let score;
  try {
    score = validateScore(req.body.result);
  } catch (error) {
    fail(400, error.message);
  }
  const changed =
    !match.result ||
    ["winner", "score1", "score2", "drawnGames"].some(
      (key) => score[key] !== match.result[key],
    );
  const later = tournament.rounds.slice(roundIndex + 1);
  if (changed && later.length && req.body.invalidateLaterRounds !== true)
    fail(
      409,
      "תיקון תוצאה זו יבטל את הסיבובים המאוחרים. יש לאשר במפורש",
      "DOWNSTREAM_ROUNDS",
    );
  // Old clients retain tournament CAS. Current clients compare only this match.
  if (!later.length && req.body.expectedResultRevision !== undefined) {
    const expected = req.body.expectedResultRevision;
    if (!Number.isInteger(expected) || expected < 0) fail(400, "יש לשלוח את גרסת התוצאה");
    const resultPath = `rounds.${roundIndex}.matches.${round.matches.indexOf(match)}`;
    const updated = await Tournament.findOneAndUpdate({
      _id: tournament._id, engineVersion: ENGINE,
      type: req.clubSwiss ? "quarterly" : "team_internal",
      phase: 'running', status: 'upcoming',
      [`rounds.${roundIndex}._id`]: round._id,
      [`rounds.${roundIndex + 1}`]: { $exists: false },
      [`${resultPath}._id`]: match._id,
      $or: [{ [`${resultPath}.resultRevision`]: expected },
        ...(expected === 0 ? [{ [`${resultPath}.resultRevision`]: { $exists: false } }] : [])],
    }, {
      $set: { [`${resultPath}.result`]: { ...score, enteredAt: new Date(), enteredBy: req.user._id } },
      $inc: { [`${resultPath}.resultRevision`]: 1, revision: 1 },
    }, { new: true, runValidators: true });
    if (!updated) fail(409, "התוצאה או מבנה הסיבובים עודכנו. בדקו את המצב החדש לפני ניסיון נוסף", "STALE_RESULT");
    notifyTournament(req, updated);
    return res.json(serialize(updated));
  }
  revision(req, tournament);
  const rounds = tournament.rounds
    .slice(0, changed ? roundIndex + 1 : undefined)
    .map((r) => r.toObject());
  rounds[roundIndex].matches.find(
    (m) => String(m._id) === req.params.matchId,
  ).result = { ...score, enteredAt: new Date(), enteredBy: req.user._id };
  rounds[roundIndex].matches.find(m => String(m._id) === req.params.matchId).resultRevision = (match.resultRevision || 0) + 1;
  const invalidatedRounds = tournament.invalidatedRounds.map((entry) =>
    entry.toObject(),
  );
  if (changed && later.length)
    invalidatedRounds.push({
      invalidatedAt: new Date(),
      invalidatedBy: req.user._id,
      reason: `Correction to round ${round.number}`,
      rounds: later.map((r) => r.toObject()),
    });
  res.json(await commit(req, { rounds, invalidatedRounds }));
});
export const closeInternalTournament = asyncHandler(async (req, res) => {
  const tournament = await load(req);
  revision(req, tournament);
  if (
    !tournament.rounds.length ||
    tournament.rounds.some((r) => r.matches.some((m) => !m.result))
  )
    fail(400, "ניתן לסיים רק טורניר עם סיבובים שכל תוצאותיהם הוזנו");
  const finalStandings = calculateStandings(
    tournament.playerParticipants,
    tournament.rounds,
  );
  res.json(
    await commit(req, {
      status: "completed",
      phase: "completed",
      ...(tournament.roundTimers?.get(String(tournament.rounds.length))?.status === 'running'
        ? { [`roundTimers.${tournament.rounds.length}`]: stopRoundTimer(
            tournament.roundTimers.get(String(tournament.rounds.length)),
          ) }
        : {}),
      finalStandings,
      closedAt: new Date(),
      closedBy: req.user._id,
    }),
  );
});
export const createHistoricalInternal = asyncHandler(async (req, res) => {
  const { teamId, results, date } = req.body;
  if (
    !validId(teamId) ||
    !date ||
    !Array.isArray(results) ||
    results.length < 2 ||
    results.length > 128
  )
    fail(400, "נבחרת, תאריך ולפחות שתי תוצאות נדרשים");
  if (results.some((row) => !row || typeof row !== "object"))
    fail(400, "תוצאות לא חוקיות");
  const playerIds = results.map((r) => r.player);
  if (!playerIds.every(validId) || new Set(playerIds).size !== playerIds.length)
    fail(400, "שחקנים לא חוקיים או כפולים");
  const [team, players] = await Promise.all([
    Team.findById(teamId),
    Player.find({ _id: { $in: playerIds }, playerType: "team" }),
  ]);
  if (!team || players.length !== results.length)
    fail(400, "נבחרת או שחקנים לא נמצאו");
  const byId = new Map(players.map((p) => [p.id, p]));
  const positions = new Set();
  const finalStandings = results
    .map((row) => {
      if (
        !Number.isInteger(row.position) ||
        row.position < 1 ||
        row.position > results.length ||
        positions.has(row.position) ||
        !Number.isInteger(row.points) ||
        row.points < 0 ||
        row.points > 10000
      )
        fail(
          400,
          "מיקומים חייבים להיות ייחודיים ורציפים, וניקוד מספר שלם שאינו שלילי",
        );
      positions.add(row.position);
      const metrics = {};
      for (const key of ["omp", "gwp", "ogp"]) {
        if (
          row[key] !== undefined &&
          row[key] !== null &&
          (typeof row[key] !== "number" ||
            !Number.isFinite(row[key]) ||
            row[key] < 0 ||
            row[key] > 1)
        )
          fail(400, "אחוזי שוברי שוויון חייבים להיות בין 0 ל-1");
        metrics[key] = row[key] ?? null;
      }
      return {
        player: row.player,
        playerName: snapshot(byId.get(row.player)).nameSnapshot,
        position: row.position,
        points: row.points,
        ...metrics,
      };
    })
    .sort((a, b) => a.position - b.position);
  if (
    finalStandings.some(
      (row, index) => index && row.points > finalStandings[index - 1].points,
    )
  )
    fail(400, "סדר המיקומים אינו תואם לניקוד");
  const created = await Tournament.create({
    ...base(team, players.map(snapshot), req, "historical"),
    finalStandings,
    phase: "completed",
    status: "completed",
    closedAt: new Date(),
    closedBy: req.user._id,
  });
  res.status(201).json(serialize(created));
});
export async function allStarsRankingData(teamId) {
  if (!validId(teamId)) return { competitionYear: COMPETITION_YEAR, rankings: [] };
  const tournaments = await Tournament.find({
    engineVersion: ENGINE,
    type: "team_internal",
    phase: "completed",
    status: "completed",
    competitionYear: COMPETITION_YEAR,
    practiceOnly: { $ne: true },
    team: teamId,
  }).select("finalStandings");
  const meetings = await Tournament.find({type:'inter_team', engineVersion:ENGINE, phase:'completed', status:'completed', 'interTeamSides.team':teamId}).select('playerParticipants rounds interTeamSides');
  const meetingResults = meetings.map(meeting => {
    const members = new Set(meeting.playerParticipants.filter(p=>String(p.team)===teamId).map(p=>String(p.player)));
    return {finalStandings:calculateInterTeamPersonalStandings(meeting).filter(row=>members.has(row.player))};
  });
  const totals = new Map();
  for (const tournament of [...tournaments,...meetingResults])
    for (const row of tournament.finalStandings) {
      const key = String(row.player);
      const current = totals.get(key) || {
        playerId: key,
        playerName: row.playerName,
        points: 0,
        tournaments: 0,
      };
      current.points += row.points;
      current.tournaments++;
      totals.set(key, current);
    }
  const players = await Player.find({ _id: { $in: [...totals.keys()] } })
    .select("firstName lastName team")
    .populate("team", "name logo logoMedia");
  const playersById = new Map(players.map((p) => [p.id, p]));
  const rows = [...totals.values()]
    .map((row) => {
      const player = playersById.get(row.playerId);
      return {
        ...row,
        playerName: player
          ? `${player.firstName} ${player.lastName}`
          : row.playerName,
        team: player?.team
          ? {
              id: player.team.id,
              name: player.team.name,
              logo: player.team.toJSON().logo || "",
            }
          : null,
      };
    })
    .filter((row) => row.team?.id === teamId)
    .sort(
      (a, b) =>
        b.points - a.points ||
        a.playerName.localeCompare(b.playerName, "he") ||
        a.playerId.localeCompare(b.playerId),
    );
  return {
    competitionYear: COMPETITION_YEAR,
    rankings: rows.map((row, index) => ({ ...row, position: index + 1 })),
  };
}
export const getAllStarsRankings = asyncHandler(async (req, res) => {
  if (!validId(req.query.teamId)) fail(400, "יש לבחור נבחרת לצפייה בדירוג");
  res.json(await allStarsRankingData(req.query.teamId));
});
