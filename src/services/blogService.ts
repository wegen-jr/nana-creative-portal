import apiClient from "./apiClient";
import { Post } from "@/types/api.types";
import { unwrapItem, unwrapList } from "@/utils/apiHelpers";

/**
 * Blog Service consuming /posts endpoints.
 */
export const blogService = {
  async getAllPosts(): Promise<Post[]> {
    const response = await apiClient.get<unknown>("/posts");
    return unwrapList<Post>(response.data);
  },

  async getPostById(id: string): Promise<Post> {
    const response = await apiClient.get<unknown>(`/posts/${id}`);
    return unwrapItem<Post>(response.data);
  },

  async createPost(formData: FormData): Promise<Post> {
    const response = await apiClient.post<unknown>("/posts", formData);
    return unwrapItem<Post>(response.data);
  },

  async updatePost(id: string, formData: FormData): Promise<Post> {
    const response = await apiClient.patch<unknown>(`/posts/${id}`, formData);
    return unwrapItem<Post>(response.data);
  },

  async deletePost(id: string): Promise<void> {
    await apiClient.delete(`/posts/${id}`);
  },
};
