import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Grid2X2, List, Plus, BookmarkCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import PageHeader from '../../components/common/PageHeader';
import BookmarkCard from '../../components/bookmarks/BookmarkCard';
import BookmarkFilters from '../../components/bookmarks/BookmarkFilters';
import EmptyState from '../../components/common/EmptyState';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import { useBookmarkStore } from '../../store/bookmarkStore';
import { useCategoryStore } from '../../store/categoryStore';
import { useUIStore } from '../../store/uiStore';

const initialFilters = () => ({ q: '', platform: 'all', categoryId: '', status: 'all', priority: 'all', sort: 'newest', from: '', to: '' });

export default function BookmarksPage() {
  const { bookmarks, fetch, remove } = useBookmarkStore();
  const { categories, fetch: getCategories } = useCategoryStore();
  const { view, setView } = useUIStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState(() => ({ ...initialFilters(), categoryId: searchParams.get('categoryId') || '' }));
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch().catch((error) => toast.error(error.message));
    getCategories().catch((error) => toast.error(error.message));
  }, [fetch, getCategories]);

  // Allows category cards on the Dashboard and Categories page to navigate
  // directly to an already-filtered Library. Supports browser Back/Forward.
  const categoryParam = searchParams.get('categoryId') || '';
  useEffect(() => { setFilters((previous) => previous.categoryId === categoryParam ? previous : ({ ...previous, categoryId: categoryParam })); }, [categoryParam]);
  const applyFilters = (next) => {
    const updated = typeof next === 'function' ? next(filters) : next;
    setFilters(updated);
    if (updated.categoryId !== filters.categoryId) {
      const params = new URLSearchParams(searchParams);
      if (updated.categoryId) params.set('categoryId', updated.categoryId);
      else params.delete('categoryId');
      setSearchParams(params, { replace: true });
    }
  };

  const filtered = useMemo(() => bookmarks.filter((b) => {
    const search = filters.q.toLowerCase();
    const text = [b.title, b.notes, b.categoryName, b.platform, ...(b.tags || [])].join(' ').toLowerCase();
    return (!search || text.includes(search)) &&
      (filters.platform === 'all' || b.platform === filters.platform) &&
      (filters.status === 'all' || b.status === filters.status) &&
      (filters.priority === 'all' || (b.priority || 'normal') === filters.priority) &&
      (!filters.categoryId || (filters.categoryId === '__uncategorised__' ? !b.categoryId : String(b.categoryId || '') === filters.categoryId)) &&
      (!filters.from || b.savedAt?.slice(0, 10) >= filters.from) &&
      (!filters.to || b.savedAt?.slice(0, 10) <= filters.to);
  }).sort((a, b) => filters.sort === 'title' ? String(a.title).localeCompare(String(b.title)) :
    filters.sort === 'oldest' ? new Date(a.savedAt) - new Date(b.savedAt) : new Date(b.savedAt) - new Date(a.savedAt)), [bookmarks, filters]);

  const confirm = async () => {
    if (!toDelete || busy) return;
    setBusy(true);
    try {
      await remove(toDelete._id);
      await getCategories();
      toast.success('Bookmark deleted');
      setToDelete(null);
    } catch (error) { toast.error(error.message); }
    finally { setBusy(false); }
  };
  const selected = categories.find((category) => category._id === filters.categoryId);
  const selectedName = filters.categoryId === '__uncategorised__' ? 'Uncategorised' : selected?.name;

  return (
    <>
      <PageHeader eyebrow="YOUR SAVED UNIVERSE" title={<>My <span className="accent">Library</span></>}
        description={selectedName ? `Viewing ${selectedName} · ${filtered.length} saved items` : `${bookmarks.length} saved items, organised and ready whenever you need them.`}
        action={<Link className="btn btn-primary" to="/app/bookmarks/new"><Plus size={17} /> Save a link</Link>} />
      <BookmarkFilters filters={filters} setFilters={applyFilters} categories={categories} />
      <div className="panel-head listing-head">
        <h2><BookmarkCheck size={20} /> Saved Content ({filtered.length})</h2>
        <div className="view-switch">
          <button className={view === 'grid' ? 'selected' : ''} onClick={() => setView('grid')} aria-label="Grid view"><Grid2X2 size={18}/></button>
          <button className={view === 'list' ? 'selected' : ''} onClick={() => setView('list')} aria-label="List view"><List size={18}/></button>
        </div>
      </div>
      {filtered.length ? (
        <div className={`bookmarks-grid ${view === 'list' ? 'list-view' : ''}`}>
          {filtered.map((bookmark) => <BookmarkCard key={bookmark._id} bookmark={bookmark} onDelete={setToDelete} compact={view === 'list'} />)}
        </div>
      ) : <EmptyState title="No bookmarks found" description="Try another category or clear your filters." action="Save a link" href="/app/bookmarks/new" />}
      <ConfirmDialog open={Boolean(toDelete)} title="Delete this bookmark?"
        message="The original website will not be affected, but this saved reference and related reminders will be removed."
        loading={busy} onCancel={() => setToDelete(null)} onConfirm={confirm} />
    </>
  );
}
