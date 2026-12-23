import MagazineStory from '../features/home/components/MagazineStory';
import {newsImage,newsHref} from '../features/home/utils/homeMedia';
import {Link} from 'react-router-dom';
import PublicUpdateCard from '../features/updates/components/PublicUpdateCard';
import { useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '../hooks/redux';
import { fetchUpdates } from '../features/updates/updatesSlice';
import { PageHero } from '../components/ui/PageHero';
export default function NewsPage() {
  const {hash}=useLocation();
  const dispatch = useAppDispatch();
  const { updates, isLoading, hasLoaded, error } = useAppSelector(
    (state) => state.updates,
  );
  useEffect(() => {
    dispatch(fetchUpdates());
  }, [dispatch]);
  const selected=updates.find(update=>hash==='#update-'+update.id);
  const loading=isLoading||(!hasLoaded&&!updates.length&&!error);
  useEffect(()=>{if(hash.startsWith("#update-")&&!loading)document.getElementById(hash.slice(1))?.scrollIntoView({block:"start"});},[hash,loading,updates]);
  return (
    <div>
      <PageHero
        variant="light"
        title="חדשות הליגה"
        highlightWord="חדשות"
        subtitle="העדכונים וההכרזות של קהילת CardSchool"
      />
      <div className="container py-12">
        {error && <p role="alert">{error}</p>}
        {loading ? (
          <p role="status">טוען חדשות...</p>
        ) : (
          <>{selected&&<div className="mb-8" data-analytics-kind="news_article" data-analytics-id={selected.id}><Link to="/news" className="inline-block mb-4 font-bold">חזרה לכל החדשות ←</Link><PublicUpdateCard update={selected} full/><div data-analytics-end aria-hidden="true" className="h-px"/></div>}<div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {updates.filter(update=>update.id!==selected?.id).map(update=><MagazineStory key={update.id} title={update.title} image={newsImage(update)} to={newsHref(update)} label="חדשות"/>)}
          </div></>
        )}
        {!loading && !error && !updates.length && (
          <p>עדכונים יופיעו כאן לאחר פרסומם.</p>
        )}
      </div>
    </div>
  );
}
