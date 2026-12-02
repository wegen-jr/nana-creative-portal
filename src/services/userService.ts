import apiClient from "./apiClient";
import { CreateUserDto, UpdateUserDto, UserResponseDto } from "@/types/api.types";
import { unwrapItem, unwrapList } from "@/utils/apiHelpers";

/**
 * User Service consuming /user endpoints.
 */
export const userService = {
  async getAllUsers(): Promise<UserResponseDto[]> {
    const response = await apiClient.get<unknown>("/user");
    return unwrapList<UserResponseDto>(response.data);
  },

  async getUserById(id: string): Promise<UserResponseDto> {
    const response = await apiClient.get<unknown>(`/user/${id}`);
    return unwrapItem<UserResponseDto>(response.data);
  },

  async createUser(dto: CreateUserDto): Promise<UserResponseDto> {
    const response = await apiClient.post<unknown>("/user", dto);
    return unwrapItem<UserResponseDto>(response.data);
  },

  async updateUser(id: string, dto: UpdateUserDto): Promise<UserResponseDto> {
    const response = await apiClient.patch<unknown>(`/user/${id}`, dto);
    return unwrapItem<UserResponseDto>(response.data);
  },

  async deleteUser(id: string): Promise<UserResponseDto> {
    const response = await apiClient.delete<unknown>(`/user/${id}`);
    return unwrapItem<UserResponseDto>(response.data);
  },
};

export default userService;
