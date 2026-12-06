import { ArrowRight } from 'lucide-react';
import { Link, type To } from 'react-router-dom';
import Button from './Button';

interface Props {
  to: To;
  label: string;
  className?: string;
}

/** Page navigation only; cancel and view-mode actions are separate. */
export default function PageBackButton({ to, label, className }: Props) {
  return (
    <Button asChild contextual variant="outline" className={`min-h-11 gap-2 max-w-full whitespace-normal text-start ${className || ''}`}>
      <Link to={to} dir="rtl" data-page-back="true">
        <ArrowRight size={18} className="shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </Link>
    </Button>
  );
}
