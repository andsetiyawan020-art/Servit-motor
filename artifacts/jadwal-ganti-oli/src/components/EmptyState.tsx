import { LucideIcon } from 'lucide-react';
import { ReactNode } from 'react';

export function EmptyState({ 
  icon: Icon, 
  title, 
  description, 
  action 
}: { 
  icon: LucideIcon, 
  title: string, 
  description: string, 
  action?: ReactNode 
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center p-8 mt-12 bg-card/50 rounded-2xl border border-dashed mx-4">
      <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4 text-muted-foreground">
        <Icon size={32} />
      </div>
      <h3 className="text-lg font-semibold text-foreground mb-2">{title}</h3>
      <p className="text-sm text-muted-foreground mb-6 max-w-[250px]">{description}</p>
      {action}
    </div>
  );
}
