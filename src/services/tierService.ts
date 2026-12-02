import apiClient from "./apiClient";
import serviceDepartmentService from "./serviceDepartmentService";
import { CreateServiceTierDto, ServiceTier } from "@/types/api.types";
import { safeNumber, unwrapItem } from "@/utils/apiHelpers";

/**
 * Service Tier Service consuming /services/{id}/tiers and /services/tiers/{tierId}/status endpoints.
 */
export const tierService = {
  async getAllTiers(includeInactive = true): Promise<ServiceTier[]> {
    const services = await serviceDepartmentService.getAllServices(includeInactive);
    const flattenedTiers: ServiceTier[] = [];

    for (const s of Array.isArray(services) ? services : []) {
      const tiersList = Array.isArray(s.tiers)
        ? s.tiers
        : Array.isArray(s.pricingTiers)
        ? s.pricingTiers
        : [];
      for (const t of tiersList) {
        flattenedTiers.push({
          ...t,
          defaultRateUsd: safeNumber(t.defaultRateUsd),
          isActive: t.isActive ?? true,
          serviceId: s.id,
          serviceName: s.name,
          serviceCode: s.code,
        });
      }
    }

    return flattenedTiers;
  },

  async createTier(
    serviceId: string,
    dto: CreateServiceTierDto
  ): Promise<ServiceTier> {
    const response = await apiClient.post<unknown>(
      `/services/${serviceId}/tiers`,
      {
        name: dto.name.trim(),
        defaultRateUsd: safeNumber(dto.defaultRateUsd),
      }
    );
    const item = unwrapItem<ServiceTier>(response.data);
    return {
      ...item,
      defaultRateUsd: safeNumber(item?.defaultRateUsd, safeNumber(dto.defaultRateUsd)),
    };
  },

  async toggleTierStatus(
    tierId: string,
    isActive: boolean
  ): Promise<ServiceTier> {
    const response = await apiClient.patch<unknown>(
      `/services/tiers/${tierId}/status`,
      null,
      {
        params: { isActive },
      }
    );
    const item = unwrapItem<ServiceTier>(response.data);
    return {
      ...item,
      defaultRateUsd: safeNumber(item?.defaultRateUsd),
    };
  },
};

export default tierService;
