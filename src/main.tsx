import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import {ANALYTICS_ENABLED,MEASUREMENT_ID,browserAnalytics,clearLegacyGaCookies,installAnalyticsGuard,readConsent} from './features/analytics/analytics';
import {AGGREGATE_ENABLED,aggregateAnalytics} from './features/analytics/aggregateAnalytics';
import { store } from './store';
import './index.css';
import './styles/magazine.css';

installAnalyticsGuard();
if(AGGREGATE_ENABLED){
  if(!ANALYTICS_ENABLED||readConsent()!=='accepted')clearLegacyGaCookies(document,MEASUREMENT_ID);
  aggregateAnalytics().installNavigationGuard();
}
if(ANALYTICS_ENABLED||AGGREGATE_ENABLED){
  const guardAuth=()=>{
    const auth=store.getState().auth;
    const blocked=auth.isLoading||auth.isAuthenticated;
    if(AGGREGATE_ENABLED)aggregateAnalytics().setAuthBlocked(blocked);
    if(ANALYTICS_ENABLED)browserAnalytics().setAuthBlocked(blocked);
  };
  guardAuth();
  store.subscribe(guardAuth);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </Provider>
  </StrictMode>
);