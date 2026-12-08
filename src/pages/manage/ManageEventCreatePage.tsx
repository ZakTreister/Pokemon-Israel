import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import EventEditor from '../../features/events/EventEditor';
import { eventsService } from '../../services/events';
import type { EventInput } from '../../types/event';
import { requestError } from '../../utils/requestError';

export default function ManageEventCreatePage() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const create = async (data: EventInput) => {
    setBusy(true);
    try {
      const event = await eventsService.create(data);
      navigate('/manage/events/' + event.id, { replace: true });
    } catch (error) {
      throw new Error(requestError(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold">יצירת אירוע חדש</h2>
      <EventEditor onSave={create} busy={busy} />
    </div>
  );
}
