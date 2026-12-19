import { lazy, Suspense, type ComponentProps } from 'react';
import { PanelLoading } from '@/components/DeferredPanels';
import type { MapView as MapViewComponent, SchoolLocationMap as SchoolLocationMapComponent } from '@/components/MapView';

const LazyMapView = lazy(() => import('@/components/MapView').then((module) => ({ default: module.MapView })));
const LazySchoolLocationMap = lazy(() => import('@/components/MapView').then((module) => ({ default: module.SchoolLocationMap })));

export function MapView(props: ComponentProps<typeof MapViewComponent>) {
  return <Suspense fallback={<PanelLoading />}><LazyMapView {...props} /></Suspense>;
}

export function SchoolLocationMap(props: ComponentProps<typeof SchoolLocationMapComponent>) {
  return <Suspense fallback={<PanelLoading />}><LazySchoolLocationMap {...props} /></Suspense>;
}
