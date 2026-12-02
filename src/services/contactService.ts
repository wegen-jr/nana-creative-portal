import apiClient from "./apiClient";
import {
  ContactRequest,
  CreateContactDto,
  UpdateContactDto,
} from "@/types/api.types";
import { unwrapItem, unwrapList } from "@/utils/apiHelpers";

/**
 * Contact Service consuming /contacts endpoints.
 */
export const contactService = {
  async getAllContacts(): Promise<ContactRequest[]> {
    const response = await apiClient.get<unknown>("/contacts");
    return unwrapList<ContactRequest>(response.data);
  },

  async getContactById(id: string): Promise<ContactRequest> {
    const response = await apiClient.get<unknown>(`/contacts/${id}`);
    return unwrapItem<ContactRequest>(response.data);
  },

  async createContact(dto: CreateContactDto): Promise<ContactRequest> {
    const response = await apiClient.post<unknown>("/contacts", dto);
    return unwrapItem<ContactRequest>(response.data);
  },

  async updateContact(
    id: string,
    dto: UpdateContactDto
  ): Promise<ContactRequest> {
    const response = await apiClient.patch<unknown>(`/contacts/${id}`, dto);
    return unwrapItem<ContactRequest>(response.data);
  },

  async deleteContact(id: string): Promise<ContactRequest | void> {
    const response = await apiClient.delete<unknown>(`/contacts/${id}`);
    return unwrapItem<ContactRequest>(response.data);
  },
};

export default contactService;
