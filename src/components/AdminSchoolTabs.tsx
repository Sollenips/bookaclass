import { AdminSchoolReminders } from '@/components/AdminSchoolReminders';
import { includesSearch, normalizeSearch } from '@/lib/classSearch';
import { schoolCategories } from '@/lib/schoolCategories';
import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Loader2, Accessibility, MapPin, Check, ChevronRight, Eye, Search } from 'lucide-react';
import { supabase, type ClassItem } from '@/lib/supabase';
import { CATEGORY_COLORS } from '@/lib/constants';
import { useI18n } from '@/lib/i18nContext';
import { combineSchoolSchedules, type SchoolGroup } from '@/lib/schoolGroups';
import { publishStudioClass } from '@/lib/studioClassApproval';
import { AdminSchoolPreview } from '@/components/AdminSchoolPreview';
import type { SchoolReview } from '@/lib/schoolReviews';
import { AdminPhotoPreview } from '@/components/AdminPhotoPreview';
import { adminClassGroups, nextPublicationWindowChange, publicationDate, recentPublishedClasses } from '@/lib/adminClassGroups';
import { CategoryIcon } from '@/components/CategoryIcon';
import { nextSchoolRegistrationChange, recentSchoolRegistrations, schoolRegistrationTime, sortSchoolOwnerGroups, type SchoolOwnerSort } from '@/lib/adminRecentSchools';

export function ClassesTab({
  classes,
  publishedStoreIds,
  onApprove,
  approvingClassId,
  onAdd,
  onEdit,
  onDelete,
  tCat,
}: {
  classes: ClassItem[];
  publishedStoreIds: Set<string>;
  onApprove: (item: ClassItem) => void;
  approvingClassId: string | null;
  onAdd?: () => void;
  onEdit: (cls: ClassItem) => void;
  onDelete: (cls: ClassItem) => void;
  tCat: (cat: string) => string;
}) {
  const { t, lang } = useI18n();
  const [showAllPublications, setShowAllPublications] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [publicationClock, setPublicationClock] = useState(Date.now);
  useEffect(() => {
    const next = nextPublicationWindowChange(classes, publicationClock);
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(() => setPublicationClock(Date.now()), Math.max(1, Math.min(next - Date.now(), 2147483647)));
    return () => window.clearTimeout(timer);
  }, [classes, publicationClock]);
  const groups = adminClassGroups(classes, tCat, lang === 'el' ? 'el-GR' : 'en-GB');
  const selectedGroup = groups.find((group) => group.category === selectedCategory);
  const published = recentPublishedClasses(classes, publicationClock, 2);
  const publishedLastDay = recentPublishedClasses(classes, publicationClock, 1).length;
  const dateLocale = lang === 'el' ? 'el-GR' : 'en-GB';

  return (
    <div>
      <h2 className="mb-3 text-xl font-bold text-teal-950">
        {lang === 'el' ? 'Μαθήματα' : 'Classes'} ({classes.length})
      </h2>
      {onAdd && (
        <button
          onClick={onAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 transition-colors mb-4"
        >
          <Plus className="w-4 h-4" /> {t('admin.addClass')}
        </button>
      )}

      {classes.length === 0 ? (
        <div className="text-center py-16 text-stone-400">
          <p className="text-sm">{t('admin.noPendingClasses')}</p>
        </div>
      ) : (
        <div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 sm:gap-4">
            {groups.map(({ category, lessons }) => (
              <button key={category} type="button" aria-pressed={selectedCategory === category}
                onClick={() => setSelectedCategory((current) => current === category ? null : category)}
                className="relative flex min-h-32 flex-col items-center justify-center gap-3 rounded-2xl border border-teal-100 bg-white px-3 py-5 text-center text-sm font-bold text-teal-950 shadow-sm transition hover:border-teal-400 hover:bg-teal-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700 aria-pressed:border-teal-600 aria-pressed:bg-teal-50 sm:min-h-40 sm:text-base">
                <span className="absolute right-2 top-2 rounded-full bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-800">{lessons.length}</span>
                <span className={`grid h-14 w-14 place-items-center rounded-xl sm:h-16 sm:w-16 ${CATEGORY_COLORS[category] ?? 'bg-teal-50 text-teal-800'}`}>
                  <CategoryIcon category={category} className="h-7 w-7" />
                </span>
                {tCat(category)}
              </button>
            ))}
          </div>
          {selectedGroup && (
            <section className="mt-5" aria-label={tCat(selectedGroup.category)}>
              <h3 className="mb-3 text-lg font-bold text-teal-950">{tCat(selectedGroup.category)} ({selectedGroup.lessons.length})</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {selectedGroup.lessons.map((cls) => {
            const category = selectedGroup.category;
            const color = CATEGORY_COLORS[category] ?? 'bg-stone-100 text-stone-700';
            return (
              <div key={cls.id} className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden flex">
                <div className="w-24 h-24 flex-shrink-0 bg-stone-100">
                  {cls.image_url || cls.store?.image_url ? (
                    <AdminPhotoPreview value={(cls.image_url || cls.store?.image_url)!} label={cls.title} compact />
                  ) : null}
                </div>
                <div className="flex-1 p-3.5 flex flex-col justify-between">
                  <div>
                    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold mb-1 ${color}`}>
                      {tCat(category)}
                    </span>
                    <h3 className="text-sm font-bold text-stone-900 leading-tight">{cls.title}</h3>
                    <p className="text-xs text-stone-400 mt-0.5">{cls.store?.name}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1 mt-2">
                    {cls.published_at ? (
                      <span className="rounded-lg bg-emerald-100 px-2.5 py-1.5 text-xs font-semibold text-emerald-900">
                        {lang === 'el' ? 'Δημοσιευμένο' : 'Published'}
                      </span>
                    ) : (
                      <ClassApproval
                        schoolPublished={publishedStoreIds.has(cls.store_id)}
                        busy={approvingClassId === cls.id}
                        disabled={approvingClassId !== null}
                        onApprove={() => onApprove(cls)}
                      />
                    )}
                    <button
                      onClick={() => onEdit(cls)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-600 hover:bg-stone-100 transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" /> {t('admin.edit')}
                    </button>
                    <button
                      onClick={() => onDelete(cls)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-500 hover:bg-rose-50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> {t('admin.deleteClass')}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
              </div>
            </section>
          )}
        </div>
      )}
      <details className="group mt-6 rounded-2xl border border-teal-100 bg-white shadow-sm">
        <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-4 font-semibold text-teal-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700 [&::-webkit-details-marker]:hidden">
          <ChevronRight className="h-4 w-4 shrink-0 text-teal-700 transition-transform group-open:rotate-90" aria-hidden="true" />
          {lang === 'el' ? 'Τελευταίες δημοσιεύσεις' : 'Latest publications'}
          <span className="ml-auto rounded-full bg-teal-100 px-2.5 py-0.5 text-xs text-teal-900">{publishedLastDay}</span>
        </summary>
        <div className="border-t border-teal-100 p-4">
          <p className="mb-2 text-xs text-stone-500">
            {lang === 'el' ? 'Ο αριθμός αφορά το τελευταίο 24ωρο. Η λίστα εμφανίζει τις τελευταίες 48 ώρες.' : 'The count covers the last 24 hours. The list shows the last 48 hours.'}
          </p>
          {published.length === 0 ? (
            <p className="text-sm text-stone-500">{lang === 'el' ? 'Δεν υπάρχουν δημοσιεύσεις με ημερομηνία.' : 'No dated publications yet.'}</p>
          ) : (
            <>
              <ol className="divide-y divide-stone-100">
                {(showAllPublications ? published : published.slice(0, 10)).map((lesson, index) => (
                  <li key={lesson.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-sm">
                    <span className="text-stone-400">{index + 1}.</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-stone-900">{lesson.title}</p>
                      <p className="text-xs text-stone-500">{lesson.store?.name ?? tCat(lesson.category)}</p>
                    </div>
                    <time dateTime={lesson.published_at!} className="text-xs text-teal-800">{publicationDate(lesson.published_at!, dateLocale)}</time>
                    <button type="button" onClick={() => onEdit(lesson)} className="rounded-lg px-2 py-1 text-teal-700 hover:bg-teal-50">
                      <Pencil className="mr-1 inline h-3.5 w-3.5" />{t('admin.edit')}
                    </button>
                  </li>
                ))}
              </ol>
              {published.length > 10 && (
                <button type="button" onClick={() => setShowAllPublications(!showAllPublications)} className="mt-2 text-sm font-semibold text-teal-700 underline">
                  {showAllPublications ? (lang === 'el' ? 'Λιγότερα' : 'Show less') : (lang === 'el' ? 'Όλες οι δημοσιεύσεις' : 'All publications')}
                </button>
              )}
            </>
          )}
        </div>
      </details>
    </div>
  );
}

function ClassApproval({ schoolPublished, busy, disabled, onApprove }: {
  schoolPublished: boolean;
  busy: boolean;
  disabled: boolean;
  onApprove: () => void;
}) {
  const { t } = useI18n();
  if (!schoolPublished) return <p className="px-2.5 py-1.5 text-xs text-stone-500">{t('admin.approveSchoolFirst')}</p>;
  return (
    <button type="button" onClick={onApprove} disabled={disabled}
      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-60">
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
      {t('admin.approveStudio')}
    </button>
  );
}

export function StudiosTab({
  groups,
  publishedGroups,
  publicReviews,
  allGroups,
  pendingLessons,
  approvingLessonKey,
  onApproveLesson,
  canLocate,
  classes,
  onAdd,
  onAddDraft,
  onEdit,
  onDelete,
  deletingSchoolId,
  onApprove,
  approvingStoreId,
  onLocateAll,
  locating,
  tCat,
}: {
  groups: SchoolGroup[];
  publishedGroups: SchoolGroup[];
  publicReviews: SchoolReview[] | null;
  allGroups: SchoolGroup[];
  pendingLessons: { group: SchoolGroup; lessons: Parameters<typeof publishStudioClass>[0][] }[];
  approvingLessonKey: string | null;
  onApproveLesson: (lesson: Parameters<typeof publishStudioClass>[0]) => void;
  canLocate: boolean;
  classes: ClassItem[];
  onAdd: () => void;
  onAddDraft: () => void;
  onEdit: (group: SchoolGroup) => void;
  onDelete: (group: SchoolGroup) => void;
  deletingSchoolId: string | null;
  onApprove: (group: SchoolGroup, inviteOwner?: boolean) => void;
  approvingStoreId: string | null;
  onLocateAll: () => void;
  locating: { done: number; total: number } | null;
  tCat: (cat: string) => string;
}) {
  const { t, tArea, lang } = useI18n();
  const [previewGroup, setPreviewGroup] = useState<SchoolGroup | null>(null);
  const areas = new Map<string, SchoolGroup[]>();
  for (const group of publishedGroups) {
    const area = tArea(group.school.area.trim()) || (lang === 'el' ? 'Χωρίς περιοχή' : 'No area');
    const schools = areas.get(area) ?? [];
    schools.push(group);
    areas.set(area, schools);
  }
  const alphabetical = new Intl.Collator(lang, { sensitivity: 'base', numeric: true });
  const sortedAreas = [...areas].sort(([first], [second]) => alphabetical.compare(first, second));
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <button
          onClick={onAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 transition-colors"
        >
          <Plus className="w-4 h-4" /> {t('admin.addStudio')}
        </button>
        <button type="button" onClick={onAddDraft}
          className="inline-flex items-center gap-2 rounded-xl border border-teal-200 px-4 py-2.5 text-sm font-semibold text-teal-800 hover:bg-teal-50">
          <Plus className="h-4 w-4" aria-hidden="true" />
          {lang === 'el' ? 'Προσθήκη αδημοσίευτης σχολής' : 'Add unpublished school'}
        </button>
        {canLocate && (
          <button
            onClick={onLocateAll}
            disabled={locating !== null}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-stone-200 text-stone-600 text-sm font-semibold hover:bg-stone-50 transition-colors disabled:opacity-60"
          >
            {locating ? <Loader2 className="w-4 h-4 animate-spin" /> : <MapPin className="w-4 h-4" />}
            {locating ? t('admin.locating', { done: locating.done, total: locating.total }) : t('admin.locateAll')}
          </button>
        )}
      </div>

      <h2 className="mb-3 text-base font-semibold text-stone-900">{t('admin.studiosAwaitingApproval')}</h2>
      {groups.length === 0 && pendingLessons.length === 0 ? (
        <div className="rounded-xl border border-stone-200 bg-white px-4 py-3 text-stone-500">
          <p className="text-sm">{t('admin.noPendingStudios')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {groups.map((group) => {
            const store = group.school;
            const lessonNames = new Set([
              ...classes.filter((cls) => group.storeIds.has(cls.store_id)).map((cls) => cls.title),
              ...combineSchoolSchedules(group.stores).rows.map((row) => row.lesson),
            ].map((name) => name.trim().toLowerCase()).filter(Boolean));
            return (
              <div key={store.id} className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden flex">
                <div className="w-24 h-24 flex-shrink-0 bg-stone-100">
                  {store.image_url ? (
                    <AdminPhotoPreview value={store.image_url} label={store.name} compact />
                  ) : null}
                </div>
                <div className="flex-1 p-3.5 flex flex-col justify-between">
                  <div>
                    <span className="inline-block px-2 py-0.5 rounded-full text-xs font-semibold mb-1 bg-stone-100 text-stone-700">
                      {schoolCategories(store.category, store.categories).map((category) => tCat(category)).join(' / ')}
                    </span>
                    <h3 className="text-sm font-bold text-stone-900 leading-tight">{store.name}</h3>
                    <p className="text-xs text-stone-400 mt-0.5">
                      {tArea(store.area)} · {lessonNames.size} {t('admin.classes').toLowerCase()}
                    </p>
                    {store.disability_access && (
                      <span className="inline-flex items-center gap-1 mt-1 text-xs text-emerald-600">
                        <Accessibility className="w-3 h-3" /> {t('detail.accessible')}
                      </span>
                    )}
                    {!store.geocoded_at && (
                      <p className="text-xs text-amber-600 mt-1">
                        {store.latitude == null ? t('admin.notOnMap') : t('admin.approxLocation')}
                      </p>
                    )}
                    {store.school_manager && (
                      <p className="text-xs text-stone-500 mt-1">{t('detail.schoolManager')}: {store.school_manager}</p>
                    )}
                    {store.accessibility_info && (
                      <p className="text-xs text-stone-500 mt-0.5">{store.accessibility_info}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1 mt-2">
                    <button
                      type="button"
                      onClick={() => onApprove(group)}
                      disabled={approvingStoreId !== null}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-60 transition-colors"
                    >
                      {approvingStoreId === store.id
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <Check className="w-3.5 h-3.5" />}
                      {t('admin.publishOnly')}
                    </button>
                    <button
                      type="button"
                      onClick={() => onApprove(group, true)}
                      disabled={approvingStoreId !== null}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-60"
                    >
                      {t('admin.publishAndInvite')}
                    </button>
                    <button
                      onClick={() => onEdit(group)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-600 hover:bg-stone-100 transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" /> {t('admin.edit')}
                    </button>
                    <button
                      onClick={() => onDelete(group)}
                      disabled={deletingSchoolId !== null}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-500 hover:bg-rose-50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> {t('admin.deleteClass')}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {pendingLessons.length > 0 && (
        <ul className="mt-3 space-y-3">
          {pendingLessons.map(({ group, lessons }) => (
            <li key={group.school.id} className="rounded-xl border border-teal-100 bg-white p-4">
              <h3 className="text-sm font-bold">{group.school.name}</h3>
              <p className="mt-1 text-xs text-stone-600">
                {lang === 'el' ? 'Μαθήματα προς έγκριση' : 'Classes awaiting approval'}
              </p>
              <ul className="mt-2 divide-y divide-stone-100">
                {lessons.map((lesson) => {
                  const key = 'id' in lesson ? lesson.id : lesson.key;
                  const details = 'id' in lesson ? lesson : lesson.lesson;
                  return (
                    <li key={key} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <div>
                        <p className="font-medium">{details.title}</p>
                        <p className="text-xs text-stone-600">{details.weekly_schedule}</p>
                      </div>
                      <button type="button" disabled={approvingLessonKey !== null}
                        onClick={() => onApproveLesson(lesson)}
                        aria-label={t('admin.approveStudio') + ' ' + details.title}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-60">
                        {approvingLessonKey === key ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
                        {t('admin.approveStudio')}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
      <section className="mt-8">
        <h2 className="mb-3 text-base font-semibold text-stone-900">
          {t('admin.publishedSchools')} ({publishedGroups.length})
        </h2>
        {publishedGroups.length === 0 ? (
          <p className="rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm text-stone-500">
            {t('admin.noPublishedSchools')}
          </p>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(108px,128px))] items-start gap-2 sm:gap-3">
            {sortedAreas.map(([area, schools]) => (
              <details key={area} className="group min-w-0 overflow-hidden rounded-xl border border-teal-100 bg-white shadow-sm open:col-span-2">
                <summary className="relative flex min-h-24 cursor-pointer list-none flex-col items-center justify-center gap-1.5 px-4 py-2.5 text-center text-sm font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-700 [&::-webkit-details-marker]:hidden">
                  <ChevronRight className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-teal-600 transition-transform group-open:rotate-90" aria-hidden="true" />
                  <span className="break-words leading-tight">{area}</span>
                  <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs tabular-nums">{schools.length}</span>
                </summary>
                <ul className="divide-y divide-stone-200 border-t border-teal-100 bg-teal-50/30">
                  {[...schools].sort((first, second) => alphabetical.compare(first.school.name, second.school.name)).map((group) => (
                    <li key={group.school.id} className="flex flex-wrap items-center justify-between gap-1 px-3 py-2.5">
                      <div className="min-w-0 break-words">
                        <p className="text-sm font-semibold text-stone-900">{group.school.name}</p>
                        <p className="mt-0.5 text-xs text-stone-500">
                          {group.school.email?.trim() || (lang === 'el' ? 'Δεν έχει δηλωθεί email' : 'No email provided')}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => setPreviewGroup(group)} aria-haspopup="dialog"
                          aria-label={`${t('admin.schoolPreview')}: ${group.school.name}`} title={t('admin.schoolPreview')}
                          className="rounded-lg p-2 text-teal-700 hover:bg-teal-50">
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button type="button" onClick={() => onEdit(group)}
                          aria-label={`${t('admin.editSchool')}: ${group.school.name}`}
                          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50">
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          {t('admin.edit')}
                        </button>
                        <button type="button" onClick={() => onDelete(group)} disabled={deletingSchoolId !== null}
                          aria-label={`${t('admin.deleteSchool')}: ${group.school.name}`} title={t('admin.deleteSchool')}
                          className="rounded-lg p-2 text-rose-600 hover:bg-rose-50 disabled:opacity-50">
                          {deletingSchoolId === group.school.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            : <Trash2 className="h-4 w-4" aria-hidden="true" />}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        )}
      </section>
      {previewGroup && <AdminSchoolPreview group={previewGroup} reviews={publicReviews}
        onClose={() => setPreviewGroup(null)} />}
    </div>
  );
}

type SchoolOwnerAccess = {
  store_id: string;
  email: string | null;
  status: 'linked' | 'pending' | 'unconfirmed' | 'reserved';
  last_sign_in_at: string | null;
  password_updated_at: string | null;
};

export function AdminSchoolOwnersTab({ schools, storesError, onRetry }: {
  schools: SchoolGroup[];
  storesError: boolean;
  onRetry: () => void;
}) {
  const { lang, tArea } = useI18n();
  const el = lang === 'el';
  const [rows, setRows] = useState<SchoolOwnerAccess[] | null>(null);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SchoolOwnerSort>('newest');
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data, error } = await supabase.rpc('admin_list_school_owner_access');
        if (error || !Array.isArray(data)) throw error ?? new Error('Invalid owner access list');
        if (active) { setRows(data); setFailed(false); }
      } catch {
        if (active) setFailed(true);
      }
    }
    void load();
    const refresh = () => { if (!document.hidden) void load(); };
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [attempt]);

  const labels = {
    linked: el ? 'Λογαριασμός συνδεδεμένος' : 'Account linked',
    pending: el ? 'Πρόσκληση σε εκκρεμότητα' : 'Invitation pending',
    unconfirmed: el ? 'Εκκρεμεί επιβεβαίωση email' : 'Email confirmation pending',
    reserved: el ? 'Καταχωρισμένο email' : 'Email registered',
  };
  const activityDate = new Intl.DateTimeFormat(el ? 'el-GR' : 'en-GB', {
    dateStyle: 'medium', timeStyle: 'short',
  });
  const query = normalizeSearch(search);
  const joinedDate = new Intl.DateTimeFormat(el ? 'el-GR' : 'en-GB');
  const ordered = sortSchoolOwnerGroups(schools, sort, lang);
  const visible = ordered.filter(group => includesSearch(query,
    ...group.stores.flatMap(store => [store.name, store.area, tArea(store.area), store.address, store.email]),
    ...(rows ?? []).filter(row => group.storeIds.has(row.store_id)).map(row => row.email),
  ));
  return (
    <section className="rounded-2xl border border-teal-100 bg-white p-5 shadow-sm">
      <h2 className="mb-3 text-base font-semibold">{el ? 'Κατάσταση λογαριασμών σχολών' : 'School account status'}</h2>
      <AdminSchoolReminders owners={failed || storesError ? [] : rows ?? []} schools={schools.flatMap(group => group.stores.map(store => ({ id: store.id, name: store.name })))} el={el} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
      <div className="relative min-w-0 flex-1 basis-72">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500" />
        <input type="search" value={search} onChange={event => setSearch(event.target.value)}
          aria-label={el ? 'Αναζήτηση σχολής, περιοχής ή email' : 'Search school, area or email'}
          placeholder={el ? 'Αναζήτηση σχολής, περιοχής ή email' : 'Search school, area or email'}
          className="w-full rounded-xl border border-teal-200 bg-white py-3 pl-10 pr-3 text-sm outline-none placeholder:text-stone-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-100" />
      </div>
        <label className="flex min-w-0 items-center gap-2 text-sm text-stone-700">
          {el ? 'Ταξινόμηση' : 'Sort'}
          <select value={sort} onChange={event => setSort(event.target.value as SchoolOwnerSort)}
            className="min-w-0 rounded-lg border border-teal-200 bg-white px-3 py-2.5 text-sm focus:outline-teal-600">
            <option value="newest">{el ? 'Νεότερη ένταξη πρώτα' : 'Newest joining date first'}</option>
            <option value="oldest">{el ? 'Παλαιότερη ένταξη πρώτα' : 'Oldest joining date first'}</option>
            <option value="name">{el ? 'Αλφαβητικά Α–Ω' : 'Alphabetically A–Z'}</option>
          </select>
        </label>
        <button type="button" aria-pressed={sort === 'name'} onClick={() => setSort('name')}
          className="rounded-lg border border-teal-200 px-3 py-2.5 text-sm font-medium text-teal-800 aria-pressed:bg-teal-50">
          {el ? 'Α–Ω' : 'A–Z'}
        </button>
      </div>
      {failed || storesError ? (
        <div role="alert" className="text-sm text-rose-700">
          <p>{el ? 'Δεν φορτώθηκε η πρόσβαση των ιδιοκτητών.' : 'Could not load school owner access.'}</p>
          <button type="button" className="mt-2 font-semibold underline" onClick={() => {
            if (storesError) onRetry();
            else { setFailed(false); setAttempt((previous) => previous + 1); }
          }}>
            {el ? 'Δοκίμασε ξανά' : 'Try again'}
          </button>
        </div>
      ) : rows === null ? (
        <p role="status" className="text-sm text-stone-600">{el ? 'Φόρτωση…' : 'Loading…'}</p>
      ) : ordered.length === 0 ? (
        <p className="text-sm text-stone-600">{el ? 'Δεν υπάρχουν δημοσιευμένες σχολές.' : 'There are no published schools.'}</p>
      ) : visible.length === 0 ? (
        <p role="status" className="text-sm text-stone-600">{el ? 'Δεν βρέθηκε σχολή με αυτά τα στοιχεία.' : 'No schools match your search.'}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-teal-200" tabIndex={0} role="region"
          aria-label={el ? 'Πίνακας λογαριασμών σχολών' : 'School accounts table'}>
          <table className="w-full min-w-[1060px] border-collapse text-left text-sm">
            <thead className="bg-teal-50 text-teal-950">
              <tr>
                <th scope="col" className="px-4 py-3" aria-sort={sort === 'name' ? 'ascending' : 'none'}>
                  <button type="button" onClick={() => setSort('name')}>{el ? 'Σχολή' : 'School'}{sort === 'name' ? ' ↑' : ''}</button>
                </th>
                <th scope="col" className="px-4 py-3">Email</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3" aria-sort={sort === 'name' ? 'none' : sort === 'newest' ? 'descending' : 'ascending'}>
                  <button type="button" title={el ? 'Ημερομηνία πρώτης καταχώρισης της σχολής' : 'First school registration date'}
                    onClick={() => setSort(sort === 'newest' ? 'oldest' : 'newest')}>
                    {el ? 'Ένταξη' : 'Joined'}{sort === 'name' ? '' : sort === 'newest' ? ' ↓' : ' ↑'}
                  </button>
                </th>
                <th scope="col" className="px-4 py-3">{el ? 'Λογαριασμός' : 'Account'}</th>
                <th scope="col" className="px-4 py-3">{el ? 'Τελευταία σύνδεση' : 'Last sign-in'}</th>
                <th scope="col" className="px-4 py-3">{el ? 'Αλλαγή κωδικού' : 'Password update'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {visible.flatMap(group => {
                const access = new Map<string, SchoolOwnerAccess>();
                for (const row of rows) {
                  if (group.storeIds.has(row.store_id)) access.set(JSON.stringify([row.email, row.status]), row);
                }
                const registration = schoolRegistrationTime(group);
                const owners: (SchoolOwnerAccess | null)[] = access.size ? [...access.values()] : [null];
                return owners.map((row, index) => <tr key={`${group.school.id}:${index}`} className="align-top even:bg-stone-50/60 hover:bg-teal-50/40">
                  <th scope="row" className="min-w-[220px] px-4 py-3 text-left font-normal">
                    <span className="block font-semibold text-teal-950">{group.school.name}</span>
                    <span className="text-xs text-stone-600">{tArea(group.school.area)}</span>
                  </th>
                  <td className="max-w-[240px] break-words px-4 py-3 text-stone-700">{row?.email || '—'}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-stone-700">{registration === null ? '—' : <time dateTime={new Date(registration).toISOString()}>{joinedDate.format(registration)}</time>}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-block rounded-full px-2 py-1 text-xs ${!row ? 'bg-stone-100 text-stone-700' : row.status === 'linked' ? 'bg-teal-50 text-teal-800' : 'bg-amber-50 text-amber-800'}`}>
                      {row ? labels[row.status] : el ? 'Χωρίς λογαριασμό' : 'No account'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-stone-600">{!row || row.status === 'reserved' ? '—' : row.last_sign_in_at
                    ? activityDate.format(new Date(row.last_sign_in_at)) : el ? 'Δεν έχει συνδεθεί' : 'No sign-in recorded'}</td>
                  <td className={`px-4 py-3 text-xs ${row?.password_updated_at ? 'font-medium text-teal-800' : 'text-stone-600'}`}>
                    {!row || row.status === 'reserved' ? '—' : row.password_updated_at ? activityDate.format(new Date(row.password_updated_at)) : el ? 'Άγνωστο' : 'Unknown'}
                  </td>
                </tr>);
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

type AdminMember = {
  id: string;
  full_name: string | null;
  email: string | null;
  created_at: string;
  email_confirmed: boolean;
  request_count: number;
};

export function AdminMembersTab() {
  const { lang } = useI18n();
  const el = lang === 'el';
  const [result, setResult] = useState<{ members: AdminMember[] | null; failed: boolean }>({ members: null, failed: false });
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data, error } = await supabase.rpc('admin_list_members');
        if (error || !Array.isArray(data)) throw error ?? new Error('Invalid member list');
        if (active) setResult({ members: data, failed: false });
      } catch {
        if (active) setResult({ members: null, failed: true });
      }
    }
    void load();
    return () => { active = false; };
  }, [attempt]);

  const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase(lang);
  const query = normalize(search.trim());
  const members = result.members?.filter((member) => !query ||
    [member.full_name, member.email].some((value) => value && normalize(value).includes(query)));
  const date = new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeZone: 'Europe/Athens' });

  return (
    <section className="rounded-2xl border border-teal-100 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-teal-900">{el ? 'Εγγεγραμμένα μέλη' : 'Registered members'}</h2>
      {result.failed ? (
        <div role="alert" className="mt-2 text-sm text-rose-700">
          <p>{el ? 'Δεν φορτώθηκε η λίστα μελών.' : 'Could not load the member list.'}</p>
          <button type="button" className="mt-2 font-semibold underline" onClick={() => {
            setResult({ members: null, failed: false });
            setAttempt((previous) => previous + 1);
          }}>
            {el ? 'Δοκίμασε ξανά' : 'Try again'}
          </button>
        </div>
      ) : result.members === null ? (
        <p role="status" className="mt-2 text-sm text-stone-600">{el ? 'Φόρτωση…' : 'Loading…'}</p>
      ) : (
        <>
            <p className="mt-2 text-3xl font-bold tabular-nums text-teal-800">{result.members.length.toLocaleString(lang)}</p>
            <label className="mt-4 block max-w-sm text-sm font-medium">
              {el ? 'Αναζήτηση μελών' : 'Search members'}
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)}
                placeholder={el ? 'Όνομα ή email' : 'Name or email'}
                className="mt-1 w-full rounded-xl border border-teal-200 px-3 py-2 focus-visible:outline-teal-700" />
            </label>
            {members?.length ? (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-teal-50 text-teal-900">
                    <tr>
                      <th scope="col" className="p-3">{el ? 'Ονοματεπώνυμο' : 'Full name'}</th>
                      <th scope="col" className="p-3">Email</th>
                      <th scope="col" className="p-3">{el ? 'Εγγραφή' : 'Joined'}</th>
                      <th scope="col" className="p-3">{el ? 'Κατάσταση email' : 'Email status'}</th>
                      <th scope="col" className="p-3">{el ? 'Αιτήματα μαθημάτων' : 'Class requests'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {members.map((member) => (
                      <tr key={member.id}>
                        <td className="p-3 font-medium">{member.full_name || '—'}</td>
                        <td className="p-3">{member.email || '—'}</td>
                        <td className="whitespace-nowrap p-3">{date.format(new Date(member.created_at))}</td>
                        <td className="p-3">{member.email_confirmed
                          ? (el ? 'Επιβεβαιωμένο' : 'Confirmed')
                          : (el ? 'Σε εκκρεμότητα' : 'Pending')}</td>
                        <td className="p-3 tabular-nums">{member.request_count.toLocaleString(lang)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="mt-4 text-sm text-stone-600">{el ? 'Δεν βρέθηκαν μέλη.' : 'No members found.'}</p>}
          </>
      )}
    </section>
  );
}

