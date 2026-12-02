export const OPEN_INTERNAL_FILTER = {
  deletedAt: null,
  engineVersion: 'swiss-v1',
  type: 'team_internal',
  source: 'live',
  status: 'upcoming',
  phase: { $in: ['setup', 'running', null] },
};

export const openInternalPracticeFilter = (practiceOnly) => ({
  ...OPEN_INTERNAL_FILTER,
  practiceOnly: practiceOnly ? true : { $in: [false, null] },
});

export const OPEN_INTERNAL_INDEXES = [false, true].map(practiceOnly => ({
  name: practiceOnly ? 'one_open_unranked_internal_per_team' : 'one_open_ranked_internal_per_team',
  unique: true,
  partialFilterExpression: openInternalPracticeFilter(practiceOnly),
}));

export async function ensureOpenTournamentIndex(Tournament) {
  await Tournament.init();
  const indexes = await Tournament.collection.indexes();
  for (const index of OPEN_INTERNAL_INDEXES) {
    if (!indexes.some(existing => existing.name === index.name))
      await Tournament.collection.createIndex({ team: 1 }, index);
  }
  // Retire the old constraint only once both replacement constraints exist.
  for (const name of ['one_open_internal_per_team', 'one_open_internal_per_team_active']) {
    if (!indexes.some(index => index.name === name)) continue;
    await Tournament.collection.dropIndex(name).catch(error => {
      if (error.codeName !== 'IndexNotFound') throw error;
    });
  }
}
