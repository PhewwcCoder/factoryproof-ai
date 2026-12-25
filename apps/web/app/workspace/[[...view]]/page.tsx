import { notFound } from 'next/navigation';
import { WorkspaceRoute } from '@/components/workspace-route';
export default async function Page({params}: {params: Promise<{view?: string[]}>}) {const {view} = await params; const screen=view?.[0] || 'overview'; if(!['overview','evidence','buyers','compare','reviews','reports','ask','request','conflicts'].includes(screen)) notFound();return <WorkspaceRoute/>;}
