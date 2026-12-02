import apiClient from "./apiClient";
import { Company, CreateCompanyDto, UpdateCompanyDto } from "@/types/api.types";
import { unwrapItem, unwrapList } from "@/utils/apiHelpers";

/**
 * Company Service consuming /companies endpoints.
 */
export const companyService = {
  async getAllCompanies(): Promise<Company[]> {
    const response = await apiClient.get<unknown>("/companies");
    return unwrapList<Company>(response.data);
  },

  async getCompanyById(id: string): Promise<Company> {
    const response = await apiClient.get<unknown>(`/companies/${id}`);
    return unwrapItem<Company>(response.data);
  },

  async createCompany(data: FormData | CreateCompanyDto): Promise<Company> {
    let formData: FormData;
    if (data instanceof FormData) {
      formData = data;
    } else {
      formData = new FormData();
      formData.append("companyName", data.companyName.trim());
      formData.append("managerName", data.managerName.trim());
      formData.append("managerPhone", data.managerPhone.trim());
      if (data.date) {
        formData.append("date", data.date);
      }
      if (data.document) {
        formData.append("document", data.document);
      }
    }

    const response = await apiClient.post<unknown>("/companies", formData);
    return unwrapItem<Company>(response.data);
  },

  async updateCompany(
    id: string,
    data: FormData | UpdateCompanyDto
  ): Promise<Company> {
    let formData: FormData;
    if (data instanceof FormData) {
      formData = data;
    } else {
      formData = new FormData();
      if (data.companyName !== undefined) {
        formData.append("companyName", data.companyName.trim());
      }
      if (data.managerName !== undefined) {
        formData.append("managerName", data.managerName.trim());
      }
      if (data.managerPhone !== undefined) {
        formData.append("managerPhone", data.managerPhone.trim());
      }
      if (data.date !== undefined && data.date) {
        formData.append("date", data.date);
      }
      if (data.document !== undefined && data.document !== null) {
        formData.append("document", data.document);
      }
    }

    const response = await apiClient.patch<unknown>(`/companies/${id}`, formData);
    return unwrapItem<Company>(response.data);
  },

  async deleteCompany(id: string): Promise<void> {
    await apiClient.delete(`/companies/${id}`);
  },
};

export default companyService;
