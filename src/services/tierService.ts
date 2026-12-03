import apiClient from "./apiClient";
import serviceDepartmentService from "./serviceDepartmentService";
import { CreateServiceTierDto, ServiceTier } from "@/types/api.types";
import {
  pickMonetaryAmount,
  safeNumber,
  unwrapItem,
} from "@/utils/apiHelpers";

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
        const rateEtb = pickMonetaryAmount(
          t.defaultRateEtb,
          t.rateEtb,
          t.defaultRate,
          t.rate,
          t.price,
          t.amount,
          t.defaultRateUsd,
          t.rateUsd
        );
        flattenedTiers.push({
          ...t,
          defaultRateUsd: rateEtb,
          defaultRateEtb: rateEtb,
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
    const rate = safeNumber(dto.defaultRateUsd);
    const response = await apiClient.post<unknown>(
      `/services/${serviceId}/tiers`,
      {
        name: dto.name.trim(),
        defaultRateUsd: rate,
      }
    );
    const item = unwrapItem<ServiceTier>(response.data);
    const resolvedRate = pickMonetaryAmount(
      item?.defaultRateEtb,
      item?.rateEtb,
      item?.defaultRate,
      item?.rate,
      item?.price,
      item?.amount,
      item?.defaultRateUsd,
      rate
    );
    return {
      ...item,
      defaultRateUsd: resolvedRate,
      defaultRateEtb: resolvedRate,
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
    const resolvedRate = pickMonetaryAmount(
      item?.defaultRateEtb,
      item?.rateEtb,
      item?.defaultRate,
      item?.rate,
      item?.price,
      item?.amount,
      item?.defaultRateUsd
    );
    return {
      ...item,
      defaultRateUsd: resolvedRate,
      defaultRateEtb: resolvedRate,
    };
  },
};

export default tierService;
