"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import Image from "next/image";
import {
  Plus,
  Search,
  Edit,
  Trash2,
  Eye,
  RefreshCw,
  BookOpen,
  X,
  AlertCircle,
} from "lucide-react";
import BlogDrawer from "@/components/blogs/BlogDrawer";
import ConfirmationModal from "@/components/common/ConfirmationModal";
import { blogService } from "@/services/blogService";
import { Post } from "@/types/api.types";
import { useToast } from "@/contexts/ToastContext";
import {
  extractErrorMessage,
  safeDate,
  safeString,
} from "@/utils/apiHelpers";

export default function BlogEditorPage() {
  const toast = useToast();
  const mountedRef = useRef(true);

  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Drawer states
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [postToEdit, setPostToEdit] = useState<Post | null>(null);

  // Preview modal state
  const [previewPost, setPreviewPost] = useState<Post | null>(null);

  // Delete confirmation modal state
  const [postToDelete, setPostToDelete] = useState<Post | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchPosts = useCallback(
    async (showRefreshToast = false) => {
      setLoadError(null);
      try {
        const data = await blogService.getAllPosts();
        if (!mountedRef.current) return;
        setPosts(Array.isArray(data) ? data : []);
        if (showRefreshToast) {
          toast.success("Publications updated");
        }
      } catch (err: unknown) {
        if (!mountedRef.current) return;
        const msg = extractErrorMessage(err, "Unable to load blog posts.");
        setLoadError(msg);
        toast.error(msg);
      } finally {
        if (mountedRef.current) {
          setLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [toast]
  );

  useEffect(() => {
    mountedRef.current = true;
    void Promise.resolve().then(() => {
      if (mountedRef.current) {
        void fetchPosts(false);
      }
    });
    return () => {
      mountedRef.current = false;
    };
  }, [fetchPosts]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    void fetchPosts(true);
  };

  const handleCreateNew = () => {
    setPostToEdit(null);
    setIsDrawerOpen(true);
  };

  const handleEdit = (post: Post) => {
    setPostToEdit(post);
    setIsDrawerOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!postToDelete) return;
    setIsDeleting(true);
    try {
      await blogService.deletePost(postToDelete.id);
      toast.success("Blog post deleted successfully");
      setPostToDelete(null);
      void fetchPosts(false);
    } catch (err: unknown) {
      toast.handleApiError(err);
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredPosts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return posts.filter((post) => {
      if (!post) return false;
      return (
        !q ||
        safeString(post.title).toLowerCase().includes(q) ||
        safeString(post.description).toLowerCase().includes(q)
      );
    });
  }, [posts, searchTerm]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-surface rounded-2xl border border-border-subtle p-6 sm:p-8 shadow-sm transition-colors">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-brand-accent animate-pulse" />
            <span className="text-xs font-bold text-brand-primary dark:text-brand-accent uppercase tracking-wider">
              Editorial Content
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
            Blog Publications
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-xl">
            Create, edit, and curate editorial articles published to the Nana Creative portal.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="min-h-[44px] p-3 rounded-xl border border-border-subtle text-gray-500 hover:text-text-primary hover:bg-border-subtle/50 transition-colors flex items-center gap-2 text-xs font-bold cursor-pointer disabled:opacity-50"
            title="Refresh Publications"
          >
            <RefreshCw
              className={`w-4 h-4 ${isRefreshing ? "animate-spin text-brand-accent" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleCreateNew}
            className="min-h-[44px] px-5 py-3 rounded-xl bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary font-bold text-xs tracking-wide shadow-md hover:shadow-lg transition-all duration-300 flex items-center gap-2 cursor-pointer hover:-translate-y-0.5"
          >
            <Plus className="w-4 h-4" />
            <span>Create Post</span>
          </button>
        </div>
      </div>

      {loadError && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-red-600 dark:text-red-400">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span className="font-medium">{loadError}</span>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Search & Stats Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-bg-surface rounded-2xl border border-border-subtle p-4 shadow-sm transition-colors">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search articles by title or keyword..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-11 pl-10 pr-4 rounded-xl border border-border-subtle focus:border-brand-accent focus:ring-1 focus:ring-brand-accent text-xs text-text-primary outline-none bg-bg-app transition-all placeholder:text-gray-400"
          />
        </div>

        <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
          <span>Total:</span>
          <span className="font-bold text-text-primary px-2.5 py-1 rounded-lg bg-bg-app border border-border-subtle">
            {posts.length} {posts.length === 1 ? "Post" : "Posts"}
          </span>
        </div>
      </div>

      {/* Desktop Data Table + Mobile/Tablet Cards */}
      <div className="bg-bg-surface rounded-2xl border border-border-subtle shadow-sm overflow-hidden transition-colors">
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead className="sticky top-0 bg-bg-surface z-10 border-b border-border-subtle">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                <th className="py-4 px-6">Post Details</th>
                <th className="py-4 px-6">Published Date</th>
                <th className="py-4 px-6">Cover Image</th>
                <th className="py-4 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-xs">
              {loading ? (
                <tr>
                  <td colSpan={4} className="py-16 text-center text-gray-400">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-brand-accent" />
                      <span>Loading publications...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredPosts.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-16 text-center text-gray-400">
                    <div className="max-w-sm mx-auto space-y-3">
                      <BookOpen className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto" />
                      <p className="text-sm font-semibold text-text-primary">
                        No articles found
                      </p>
                      <p className="text-xs text-gray-500">
                        {searchTerm
                          ? "Try adjusting your search criteria."
                          : "Get started by creating your first editorial post."}
                      </p>
                      {!searchTerm && (
                        <button
                          type="button"
                          onClick={handleCreateNew}
                          className="mt-2 min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-primary text-white hover:bg-brand-accent hover:text-brand-primary font-bold text-xs transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Create Post</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredPosts.map((post) => {
                  const coverSrc = post.signedImageUrl || post.imageUrl || "";
                  return (
                    <tr
                      key={post.id}
                      className="hover:bg-border-subtle/30 transition-colors group"
                    >
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-3.5">
                          <div className="relative w-14 h-12 rounded-xl bg-bg-app overflow-hidden shrink-0 border border-border-subtle">
                            {coverSrc ? (
                              <Image
                                src={coverSrc}
                                alt={safeString(post.title, "Blog cover")}
                                fill
                                className="object-cover"
                                unoptimized
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-gray-400 text-[9px]">
                                No Image
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 max-w-md">
                            <h3 className="font-bold text-text-primary group-hover:text-brand-accent transition-colors truncate text-sm">
                              {safeString(post.title, "Untitled Article")}
                            </h3>
                            <p className="text-gray-500 dark:text-gray-400 line-clamp-1 mt-0.5 font-light">
                              {safeString(post.description, "No content")}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-6 text-gray-500 dark:text-gray-400 whitespace-nowrap">
                        {safeDate(post.createdAt)}
                      </td>

                      <td className="py-4 px-6 whitespace-nowrap">
                        {coverSrc ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-brand-primary/10 dark:bg-brand-primary/30 text-brand-primary dark:text-brand-accent">
                            <span className="w-1.5 h-1.5 rounded-full bg-brand-accent" />
                            Attached
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-bg-app text-gray-400 border border-border-subtle">
                            None
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewPost(post)}
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-text-primary hover:bg-border-subtle/50 transition-colors cursor-pointer"
                            title="Preview Post"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleEdit(post)}
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-brand-accent hover:bg-border-subtle/50 transition-colors cursor-pointer"
                            title="Edit Post"
                          >
                            <Edit className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setPostToDelete(post)}
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                            title="Delete Post"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile & Tablet Stacked Cards */}
        <div className="lg:hidden divide-y divide-border-subtle">
          {loading ? (
            <div className="p-8 text-center text-gray-400">
              <RefreshCw className="w-5 h-5 animate-spin text-brand-accent mx-auto mb-2" />
              <p className="text-xs">Loading publications...</p>
            </div>
          ) : filteredPosts.length === 0 ? (
            <div className="p-8 text-center text-gray-400 space-y-3">
              <BookOpen className="w-8 h-8 mx-auto text-gray-300 dark:text-gray-600" />
              <p className="text-xs font-semibold text-text-primary">
                No articles found
              </p>
              <button
                type="button"
                onClick={handleCreateNew}
                className="min-h-[44px] inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Post</span>
              </button>
            </div>
          ) : (
            filteredPosts.map((post) => {
              const coverSrc = post.signedImageUrl || post.imageUrl || "";
              return (
                <div key={post.id} className="p-4 sm:p-5 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="relative w-16 h-14 rounded-xl bg-bg-app overflow-hidden shrink-0 border border-border-subtle">
                      {coverSrc ? (
                        <Image
                          src={coverSrc}
                          alt={safeString(post.title, "Blog cover")}
                          fill
                          className="object-cover"
                          unoptimized
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-400 text-[9px]">
                          No Image
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold text-text-primary text-sm truncate">
                        {safeString(post.title, "Untitled Article")}
                      </h3>
                      <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2 mt-0.5">
                        {safeString(post.description, "No content")}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-border-subtle/50">
                    <span className="text-[11px] text-gray-400">
                      {safeDate(post.createdAt)}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPreviewPost(post)}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-gray-400 hover:text-text-primary cursor-pointer"
                        title="Preview Post"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEdit(post)}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-gray-400 hover:text-brand-accent cursor-pointer"
                        title="Edit Post"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPostToDelete(post)}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-gray-400 hover:text-red-500 cursor-pointer"
                        title="Delete Post"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Blog Creation & Edit Drawer */}
      <BlogDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onSuccess={() => void fetchPosts(false)}
        postToEdit={postToEdit}
      />

      {/* Post Preview Modal */}
      {previewPost && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewPost(null)}
        >
          <div
            className="relative w-full max-w-2xl bg-bg-surface rounded-3xl border border-border-subtle shadow-2xl p-6 sm:p-8 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewPost(null)}
              className="absolute right-4 top-4 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-gray-400 hover:text-text-primary hover:bg-border-subtle/50 transition-colors cursor-pointer"
              aria-label="Close preview"
            >
              <X className="w-5 h-5" />
            </button>

            {previewPost.signedImageUrl || previewPost.imageUrl ? (
              <div className="relative w-full h-64 rounded-2xl overflow-hidden mb-6 border border-border-subtle">
                <Image
                  src={
                    previewPost.signedImageUrl || previewPost.imageUrl || ""
                  }
                  alt={safeString(previewPost.title, "Blog cover")}
                  fill
                  className="object-cover"
                  unoptimized
                />
              </div>
            ) : null}

            <span className="text-[11px] font-semibold text-brand-primary dark:text-brand-accent px-2.5 py-0.5 rounded-md bg-brand-primary/10 dark:bg-brand-primary/30 uppercase">
              Editorial Article
            </span>

            <h2 className="text-xl sm:text-2xl font-extrabold text-text-primary mt-2">
              {safeString(previewPost.title, "Untitled Article")}
            </h2>

            <p className="text-xs text-gray-400 mt-1 mb-6">
              Published on{" "}
              {safeDate(previewPost.createdAt, {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </p>

            <div className="prose-editorial text-sm whitespace-pre-wrap leading-relaxed text-gray-600 dark:text-gray-300 border-t border-border-subtle pt-4">
              {safeString(previewPost.description, "")}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={!!postToDelete}
        onClose={() => setPostToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Blog Post"
        message={`Are you sure you want to delete "${safeString(postToDelete?.title, "this post")}"? This action cannot be undone.`}
        warningNote="The article and its cover image will be permanently removed."
        confirmText="Delete Post"
        confirmVariant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
}
