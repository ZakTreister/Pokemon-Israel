import { Link } from 'react-router-dom';
import { Card } from '../../../components/ui/Card';
import type { Team } from '../../../types/team';

export default function TeamTeachers({ teams }: { teams: Team[] }) {
  const withTeachers = teams.filter(team => team.publicTeacher);
  if (!withTeachers.some(({ publicTeacher }) =>
    publicTeacher?.description.trim() || publicTeacher?.photoUrl)) return null;

  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-extrabold">מורי הנבחרות</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {withTeachers.map(({ id, name, publicTeacher: teacher }) => teacher && (
          <Card key={id} variant="public" className="flex items-start gap-4 p-4 sm:p-6">
            {teacher.photoUrl && (
              <img src={teacher.photoUrl} alt="" loading="lazy" className="size-16 shrink-0 rounded-full object-cover" />
            )}
            <div className="min-w-0">
              <h3 className="text-lg font-bold">{teacher.name}</h3>
              <Link to={`/teams/${id}`} className="text-sm font-semibold hover:underline">{name}</Link>
              {teacher.description && <p className="mt-2 whitespace-pre-line break-words text-muted-foreground">{teacher.description}</p>}
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
