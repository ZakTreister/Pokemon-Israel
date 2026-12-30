import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import {ANALYTICS_ENABLED,browserAnalytics,installAnalyticsGuard} from './features/analytics/analytics';
import {AGGREGATE_ENABLED,aggregateAnalytics} from './features/analytics/aggregateAnalytics';
import { store } from './store';
import './index.css';
import './styles/magazine.css';

installAnalyticsGuard();
if(AGGREGATE_ENABLED)aggregateAnalytics().installNavigationGuard();
if(ANALYTICS_ENABLED||AGGREGATE_ENABLED){
  const guardAuth=()=>{
    const auth=store.getState().auth;
    (AGGREGATE_ENABLED?aggregateAnalytics():browserAnalytics()).setAuthBlocked(auth.isLoading||auth.isAuthenticated);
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