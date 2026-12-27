import { AppHeader } from '@/components/layout/app-header';
import { WorkspacePreview } from '@/components/studio/workspace-preview';

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <WorkspacePreview />
      </main>
    </div>
  );
}
