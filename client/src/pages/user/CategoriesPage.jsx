import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FolderOpen, Plus, Pencil, Trash2, Check, X, ArrowUpRight } from 'lucide-react';
import PageHeader from '../../components/common/PageHeader';
import Button from '../../components/common/Button';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import EmptyState from '../../components/common/EmptyState';
import { useCategoryStore } from '../../store/categoryStore';

export default function CategoriesPage() {
  const { categories, fetch, create, update, remove } = useCategoryStore();
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState('');
  const [editId, setEditId] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);

  // Server calculates counts from the user's actual bookmarks, so returning
  // here after saving or deleting a bookmark always refreshes the numbers.
  useEffect(() => { fetch().catch((error) => toast.error(error.message)); }, [fetch]);

  const submit = async (event) => {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await create({ name: name.trim(), parentId: parentId || null });
      setName(''); setParentId('');
      await fetch();
      toast.success('Category created');
    } catch (error) { toast.error(error.message); }
    finally { setBusy(false); }
  };
  const saveEdit = async (id) => {
    try { await update(id, { name: editValue.trim() }); await fetch(); setEditId(null); toast.success('Category renamed'); }
    catch (error) { toast.error(error.message); }
  };
  const deleteCategory = async () => {
    try { await remove(toDelete._id); await fetch(); setToDelete(null); toast.success('Category removed; bookmarks retained'); }
    catch (error) { toast.error(error.message); }
  };

  return (
    <>
      <PageHeader eyebrow="ORGANISE YOUR WORLD" title={<>Your <span className="accent">Categories</span></>}
        description="Open any category to view its saved bookmarks." />
      <form className="panel category-create" onSubmit={submit}>
        <div><h3><Plus size={19} /> Create a category</h3><p>Categories belong only to your account.</p></div>
        <input className="input" placeholder="e.g. Machine Learning" value={name} maxLength={60}
          onChange={(event) => setName(event.target.value)} required />
        <select className="input" aria-label="Parent category" value={parentId} onChange={(event) => setParentId(event.target.value)}>
          <option value="">Top-level category</option>
          {categories.filter((c) => !c.parentId).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
        </select>
        <Button type="submit" loading={busy}><Plus size={17} /> Create</Button>
      </form>
      {categories.length ? (
        <div className="category-grid">
          {categories.map((category) => (
            <article className="panel category-card sl-category-card" key={category._id}>
              {editId === category._id ? (
                <div className="inline-edit sl-category-edit">
                  <input autoFocus className="input" aria-label={`Rename ${category.name}`} value={editValue}
                    onChange={(event) => setEditValue(event.target.value)} onKeyDown={(event) => {
                      if (event.key === 'Enter') { event.preventDefault(); void saveEdit(category._id); }
                      if (event.key === 'Escape') setEditId(null);
                    }}/>
                  <button type="button" className="icon-btn" aria-label="Save category name" onClick={() => void saveEdit(category._id)}><Check size={18}/></button>
                  <button type="button" className="icon-btn" aria-label="Cancel rename" onClick={() => setEditId(null)}><X size={18}/></button>
                </div>
              ) : (
                <Link className="sl-category-open" to={`/app/bookmarks?categoryId=${encodeURIComponent(category._id)}`}
                  aria-label={`View ${category.name} bookmarks`}>
                  <div className="category-icon"><FolderOpen size={22}/></div>
                  <div className="category-content">
                    <h3>{category.name}</h3>
                    <p>{category.count || 0} saved resources</p>
                    {category.parentId && <small>Subcategory</small>}
                    {category.isDefault && <small>Default category</small>}
                  </div>
                  <ArrowUpRight className="sl-category-arrow" size={18} aria-hidden="true" />
                </Link>
              )}
              <div className="category-actions">
                <button type="button" className="icon-btn" title="Rename category" aria-label={`Rename ${category.name}`}
                  onClick={() => { setEditId(category._id); setEditValue(category.name); }}><Pencil size={17}/></button>
                <button type="button" className="icon-btn" title="Delete category" aria-label={`Delete ${category.name}`}
                  onClick={() => setToDelete(category)}><Trash2 size={17}/></button>
              </div>
            </article>
          ))}
        </div>
      ) : <EmptyState title="No categories yet" description="Create your first category using the form above." />}
      <ConfirmDialog open={Boolean(toDelete)} title={`Delete ${toDelete?.name || 'category'}?`}
        message="Bookmarks will remain in your library as Uncategorised. Delete subcategories first."
        onCancel={() => setToDelete(null)} onConfirm={deleteCategory} />
    </>
  );
}
