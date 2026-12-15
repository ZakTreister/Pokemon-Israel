import { useEffect, useState, useCallback, useMemo } from 'react';
import {useSearchParams} from 'react-router-dom';
import {readTournamentListState,writeTournamentListState} from '../../../../shared/tournamentListState.js';
import api from '../../../services/api';
import type { PageResult } from '../../../types/pagination';
import type { PublicTournamentSummary } from '../../../services/publicTournaments';
import { requestError } from '../../../utils/requestError';
export interface TournamentEntry extends PublicTournamentSummary {
  canManage?: boolean;
  engineVersion?: string;
}
export function useTournamentList(management = false) {
  const [params,setParams]=useSearchParams();
  const [localFilters, setFilterState] = useState({
    status: '',
    type: '',
    search: '',
  });
  const [localPage, setLocalPage] = useState(1);
  const query=params.toString();
  const urlState=useMemo(()=>readTournamentListState(new URLSearchParams(query)),[query]);
  const filters=management?urlState.filters:localFilters;
  const page=management?urlState.page:localPage;
  const setPage=(next:number)=>{
    if(management)setParams(current=>writeTournamentListState(current,filters,next));
    else setLocalPage(next);
  };
  const [data, setData] = useState<PageResult<TournamentEntry> | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api
      .get<PageResult<TournamentEntry>>(
        management ? '/api/tournaments/management' : '/api/tournaments',
        { params: { ...filters, type: management ? filters.type : 'quarterly', page } },
      )
      .then((response) => {
        if (active) {
          setData(response.data);
          if(response.data.page!==page){
            if(management)setParams(current=>writeTournamentListState(current,filters,response.data.page),{replace:true});
            else setLocalPage(response.data.page);
          }
        }
      })
      .catch((e) => {
        if (active) setError(requestError(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [management, filters, page, generation, setParams]);
  const setFilters = (next: typeof filters) => {
    if(management)setParams(current=>writeTournamentListState(current,next,1),{replace:next.search!==filters.search});
    else {setLocalPage(1);setFilterState(next);}
  };
  const reload = useCallback(async () => {
    setGeneration((value) => value + 1);
  }, []);
  return { filters, setFilters, page, setPage, data, error, loading, reload, query:management?writeTournamentListState(new URLSearchParams(),filters,page).toString():'' };
}
