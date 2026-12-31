'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, LayoutGrid, Plus, Trash2 } from 'lucide-react';
import {
  createAdminCategory,
  deleteAdminCategory,
  listAdminCategories,
  updateAdminCategory,
  type AdminCategory,
} from '@/features/catalog/admin-api';
import { ApiClientError } from '@/lib/http';
import { useToast } from '@/components/ToastProvider';
import { Modal } from '@/components/Modal';
import { EmptyState, LoadingSpinner } from '@/components/Feedback';

export function CategoryManager() {
  const toast = useToast();
  const [items, setItems] = useState<AdminCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminCategory | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listAdminCategories();
      setItems(res.data.items);
    } catch (err) {
      toast.error(
        'Không tải được danh mục',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setSlug('');
    setDescription('');
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (cat: AdminCategory) => {
    setEditing(cat);
    setName(cat.name);
    setSlug(cat.slug);
    setDescription(cat.description ?? '');
    setIsActive(cat.is_active);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Vui lòng nhập tên danh mục');
      return;
    }

    setBusy(true);
    try {
      if (editing) {
        await updateAdminCategory(editing.category_id, {
          name: name.trim(),
          slug: slug.trim() || undefined,
          description: description.trim() || null,
          is_active: isActive,
        });
        toast.success('Đã cập nhật danh mục', name.trim());
      } else {
        await createAdminCategory({
          name: name.trim(),
          slug: slug.trim() || undefined,
          description: description.trim() || null,
          is_active: isActive,
        });
        toast.success('Đã tạo danh mục mới', name.trim());
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      toast.error(
        'Lưu danh mục thất bại',
        err instanceof ApiClientError ? err.message : undefined
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (cat: AdminCategory) => {
    if (!window.confirm(`Xóa danh mục "${cat.name}"?`)) return;
    try {
      await deleteAdminCategory(cat.category_id);
      toast.success('Đã xóa danh mục', cat.name);
      await load();
    } catch (err) {
      toast.error(
        'Không thể xóa danh mục',
        err instanceof ApiClientError ? err.message : undefined
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
            <LayoutGrid className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-sm font-bold text-slate-900">Quản lý danh mục</h2>
            <p className="text-xs text-slate-500">
              Thêm, sửa, ẩn hoặc xóa danh mục sản phẩm ({items.length} danh mục)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Thêm danh mục
        </button>
      </div>

      {loading ? (
        <LoadingSpinner label="Đang tải danh sách danh mục..." />
      ) : items.length === 0 ? (
        <EmptyState
          title="Chưa có danh mục nào"
          description="Hãy tạo danh mục đầu tiên để gán cho sản phẩm."
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Tên danh mục</th>
                <th className="px-4 py-3">Slug</th>
                <th className="px-4 py-3">Mô tả</th>
                <th className="px-4 py-3 text-center">Số SP</th>
                <th className="px-4 py-3 text-center">Trạng thái</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((cat) => (
                <tr key={cat.category_id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono text-slate-500">#{cat.category_id}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">{cat.name}</td>
                  <td className="px-4 py-3 font-mono text-slate-600">{cat.slug}</td>
                  <td className="max-w-xs truncate px-4 py-3 text-slate-500">
                    {cat.description || '—'}
                  </td>
                  <td className="px-4 py-3 text-center font-medium text-slate-700">
                    {cat.product_count}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        cat.is_active
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {cat.is_active ? 'Hoạt động' : 'Đang ẩn'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(cat)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3 w-3" />
                        Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(cat)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3 w-3" />
                        Xóa
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Chỉnh sửa danh mục' : 'Thêm danh mục mới'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Tên danh mục *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Phụ kiện thời trang"
              className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Slug (để trống = tự sinh không dấu)
            </label>
            <input
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="phu-kien-thoi-trang"
              className="h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Mô tả</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mô tả ngắn gọn về danh mục..."
              className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Hiển thị hoạt động (is_active)
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {busy ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Tạo danh mục'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
