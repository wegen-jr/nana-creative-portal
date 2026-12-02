import apiClient from "./apiClient";
import { CreatePartnerDto, Partner, UpdatePartnerDto } from "@/types/api.types";
import { unwrapItem, unwrapList } from "@/utils/apiHelpers";

/**
 * Partner Service.
 */
export const partnerService = {
  async getPartners(): Promise<Partner[]> {
    try {
      const response = await apiClient.get<unknown>("/partners");
      return unwrapList<Partner>(response.data);
    } catch {
      return [];
    }
  },

  async createPartner(dto: CreatePartnerDto): Promise<Partner> {
    const response = await apiClient.post<unknown>("/partners", dto);
    return unwrapItem<Partner>(response.data);
  },

  async updatePartner(id: string, dto: UpdatePartnerDto): Promise<Partner> {
    const response = await apiClient.patch<unknown>(`/partners/${id}`, dto);
    return unwrapItem<Partner>(response.data);
  },

  async deletePartner(id: string): Promise<void> {
    await apiClient.delete(`/partners/${id}`);
  },
};
