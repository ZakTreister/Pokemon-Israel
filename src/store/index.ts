import { configureStore } from '@reduxjs/toolkit';
import authReducer, { logout } from '../features/auth/authSlice';
import tournamentsReducer from '../features/tournaments/tournamentsSlice';
import updatesReducer from '../features/updates/updatesSlice';
import userReducer from '../features/user/userSlice';
import decksReducer from '../features/decks/decksSlice';
import seasonsReducer from '../features/seasons/seasonsSlice';
import playersReducer from '../features/players/playersSlice';
import teamsReducer from '../features/teams/teamsSlice';
import badgesReducer from '../features/badges/badgesSlice';
import { setUnauthorizedHandler } from '../services/api';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    tournaments: tournamentsReducer,
    updates: updatesReducer,
    user: userReducer,
    decks: decksReducer,
    seasons: seasonsReducer,
    players: playersReducer,
    teams: teamsReducer,
    badges: badgesReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: ['auth/loginSuccess', 'auth/checkAuth/fulfilled'],
        ignoredActionPaths: ['payload.timestamp', 'meta.arg'],
        ignoredPaths: ['auth.user', 'auth.token'],
      },
    }),
});

// Set the store instance in the API service after initialization
setUnauthorizedHandler(() => store.dispatch(logout()));

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;