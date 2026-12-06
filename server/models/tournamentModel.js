import { OPEN_INTERNAL_INDEXES } from '../services/openInternalTournament.js';
import { tournamentImage } from '../services/tournamentImage.js';
import mongoose from 'mongoose';

const standingSchema = new mongoose.Schema({
  player: { type: mongoose.Schema.Types.ObjectId, ref: 'Player', required: true },
  playerName: { type: String, required: true },
  position: { type: Number, required: true },
  points: { type: Number, required: true, min: 0 },
  omp: { type: Number, default: null }, gwp: { type: Number, default: null }, ogp: { type: Number, default: null },
  matchesPlayed: Number, wins: Number, draws: Number, losses: Number, byes: Number,
  gameWins: Number, gameDraws: Number, gamesPlayed: Number,
}, { _id: false });
const matchSchema = new mongoose.Schema({
  table: Number,
  resultRevision: { type: Number, default: 0 },
  player1: { type: mongoose.Schema.Types.ObjectId, ref: 'Player', required: true },
  player2: { type: mongoose.Schema.Types.ObjectId, ref: 'Player', default: null },
  result: {
    type: new mongoose.Schema({
      winner: { type: String, enum: ['player1', 'player2', 'draw', 'bye'], required: true },
      score1: Number, score2: Number, drawnGames: { type: Number, default: 0 },
      enteredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, enteredAt: Date,
    }, { _id: false }),
    default: null,
  },
});
const roundTimerSchema = new mongoose.Schema({
  durationSeconds: { type: Number, required: true, min: 1, max: 10800 },
  remainingSeconds: { type: Number, required: true, min: 0, max: 10800 },
  status: { type: String, enum: ['ready', 'running', 'paused', 'finished'], required: true },
  startedAt: { type: Date, default: null },
  version: { type: Number, required: true, min: 0, default: 0 },
}, { _id: false });
const roundSchema = new mongoose.Schema({
  number: Number,
  createdAt: Date,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  benchPlayerIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Player' }],
  // Audit trail for deliberate departures from automatic bench rotation.
  manualBenchOverride: {
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    approvedAt: Date,
    repeatedPlayerIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Player' }],
  },
  matches: [matchSchema],
});

const tournamentSchema = new mongoose.Schema({
  deletedAt: { type: Date, default: null },
  deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', default: null, index: true },
  title: {
    type: String,
    required: true,
  },
  description: {
    type: String,
    required: true,
  },
  date: {
    type: Date,
    required: true,
  },
  location: {
    type: String,
    required: true,
  },
  doorsOpenTime: { type: String, default: '', match: /^(?:$|(?:[01]\d|2[0-3]):[0-5]\d)$/ },
  gamesStartTime: { type: String, default: '', match: /^(?:$|(?:[01]\d|2[0-3]):[0-5]\d)$/ },
  estimatedEndTime: { type: String, default: '', match: /^(?:$|(?:[01]\d|2[0-3]):[0-5]\d)$/ },
  maxParticipants: {
    // Club tournaments have no participant limit. Internal/team competitions retain theirs.
    type: Number,
    default: null,
    required() { return this.type === 'team_internal' || this.type === 'inter_team'; },
  },
  currentParticipants: {
    type: Number,
    default: 0,
  },
  status: {
    type: String,
    enum: ['upcoming', 'completed'],
    default: 'upcoming',
  },
  registrationDeadline: {
    type: Date,
    required: true,
  },
  image: {
    type: String,
    default: '',
    set: tournamentImage,
  },
  // New fields for recurring tournaments
  seriesId: {
    type: String,
    default: null, // Will be set for recurring tournaments
  },
  isRecurring: {
    type: Boolean,
    default: false,
  },
  // Tournament type — optional for backward compatibility with existing data
  type: {
    type: String,
    enum: ['team_internal', 'inter_team', 'quarterly'],
    default: null,
  },
  // Optional reference to the season this tournament belongs to
  season: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Season',
    default: null,
  },
  // Isolated Player-based engine; legacy User-based participants/results remain intact.
  engineVersion: { type: String, default: null },
  scoringPolicy: String,
  team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
  teamNameSnapshot: String, teamLogoSnapshot: String,
  interTeamSides: [{ team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team' }, nameSnapshot: String, logoSnapshot: String }],
  practiceOnly: { type: Boolean, default: false },
  competitionYear: { type: String, default: null },
  phase: { type: String, enum: ['setup', 'running', 'completed'], default: null },
  source: { type: String, enum: ['live', 'historical'], default: null },
  revision: { type: Number, default: 0 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  closedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, closedAt: Date,
  nextRoundParticipantIds: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Player' }], default: undefined },
  // Club/quarterly QR registrations reference canonical Player records,
  // without creating child login accounts or changing any team roster.
  requireCheckIn: { type: Boolean, default: false },
  clubRegistrations: [{
    player: { type: mongoose.Schema.Types.ObjectId, ref: 'Player', required: true },
    nameSnapshot: { type: String, required: true },
    citySnapshot: String,
    checkedInAt: { type: Date, default: null },
    checkedInBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    registeredAt: { type: Date, default: Date.now },
  }],
  playerParticipants: [{
    player: { type: mongoose.Schema.Types.ObjectId, ref: 'Player', required: true },
    team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
    nameSnapshot: { type: String, required: true }, citySnapshot: String,
  }],
  rounds: [roundSchema],
  // Map is updated atomically per round; score updates cannot overwrite clocks.
  roundTimers: { type: Map, of: roundTimerSchema, default: () => new Map() },
  finalStandings: [standingSchema],
  invalidatedRounds: [{ invalidatedAt: Date, invalidatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, reason: String, rounds: [roundSchema] }],
  participants: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    checkedInAt: { type: Date, default: null },
    checkedInBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    registeredAt: {
      type: Date,
      default: Date.now,
    },
  }],
  results: [{
    // Legacy rows default to User; newer club QR registrations reference Player.
    playerModel: { type: String, enum: ['User', 'Player'], default: 'User' },
    player: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: 'playerModel',
    },
    playerName: {
      type: String,
      required: true, // Store the player's display name
    },
    position: Number,
    points: Number, // Tournament ranking points (4, 3, 2, 1)
    rawPoints: Number, // Raw points from games (for calculating wins/draws/losses)
    omp: Number,
    gwp: Number,
    ogp: Number,
    deck: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Deck',
    },
  }],
}, {
  timestamps: true,
  optimisticConcurrency: true,
});

tournamentSchema.index({ engineVersion: 1, team: 1, status: 1, competitionYear: 1 });
for (const index of OPEN_INTERNAL_INDEXES)
  tournamentSchema.index({ team: 1 }, index);

// Central scope also covers legacy queries/counts and populated tournament reads.
// Audit tools may explicitly opt into deleted records; normal routes never do.
tournamentSchema.pre(/^(find|count|update|delete|distinct)/, function () {
  if (!this.getOptions().includeDeleted) this.where({ deletedAt: null });
});
tournamentSchema.pre('aggregate', function () {
  this.pipeline().unshift({ $match: { deletedAt: null } });
});

// Transform _id to id and remove __v when converting to JSON
tournamentSchema.set('toJSON', {
  transform: function(doc, ret) {
    ret.id = ret._id;
    ret.image = tournamentImage(ret.image);
    delete ret._id;
    delete ret.__v;
    return ret;
  }
});

const Tournament = mongoose.model('Tournament', tournamentSchema);
export default Tournament;
