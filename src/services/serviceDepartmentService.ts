import apiClient from "./apiClient";
import {
  CreateServiceDto,
  ServiceDepartment,
  ServiceTier,
  UpdateServiceDto,
} from "@/types/api.types";
import {
  pickMonetaryAmount,
  unwrapItem,
  unwrapList,
} from "@/utils/apiHelpers";

function normalizeTier(tier: ServiceTier): ServiceTier {
  const resolvedRate = pickMonetaryAmount(
    tier.defaultRateEtb,
    tier.rateEtb,
    tier.defaultRate,
    tier.rate,
    tier.price,
    tier.amount,
    tier.defaultRateUsd,
    tier.rateUsd
  );
  return {
    ...tier,
    defaultRateUsd: resolvedRate,
    defaultRateEtb: resolvedRate,
    isActive: tier.isActive ?? true,
  };
}

function normalizeService(service: ServiceDepartment): ServiceDepartment {
  const tiers = Array.isArray(service.tiers)
    ? service.tiers.map(normalizeTier)
    : undefined;
  const pricingTiers = Array.isArray(service.pricingTiers)
    ? service.pricingTiers.map(normalizeTier)
    : undefined;

  return {
    ...service,
    isActive: service.isActive ?? true,
    tiers: tiers || pricingTiers || [],
    pricingTiers: pricingTiers || tiers || [],
  };
}

/**
 * Service Department Service consuming /services endpoints.
 */
export const serviceDepartmentService = {
  async getAllServices(includeInactive = true): Promise<ServiceDepartment[]> {
    const response = await apiClient.get<unknown>("/services", {
      params: { includeInactive },
    });
    return unwrapList<ServiceDepartment>(response.data).map(normalizeService);
  },

  async getServiceById(id: string): Promise<ServiceDepartment> {
    const response = await apiClient.get<unknown>(`/services/${id}`);
    return normalizeService(unwrapItem<ServiceDepartment>(response.data));
  },

  async createService(dto: CreateServiceDto): Promise<ServiceDepartment> {
    const response = await apiClient.post<unknown>("/services", {
      code: dto.code.trim().toUpperCase(),
      name: dto.name.trim(),
    });
    return normalizeService(unwrapItem<ServiceDepartment>(response.data));
  },

  async updateService(
    id: string,
    dto: UpdateServiceDto
  ): Promise<ServiceDepartment> {
    const payload: UpdateServiceDto = {};
    if (dto.code !== undefined) payload.code = dto.code.trim().toUpperCase();
    if (dto.name !== undefined) payload.name = dto.name.trim();
    if (dto.isActive !== undefined) payload.isActive = dto.isActive;

    const response = await apiClient.patch<unknown>(`/services/${id}`, payload);
    return normalizeService(unwrapItem<ServiceDepartment>(response.data));
  },

  async deactivateService(id: string): Promise<ServiceDepartment> {
    return this.updateService(id, { isActive: false });
  },

  async activateService(id: string): Promise<ServiceDepartment> {
    return this.updateService(id, { isActive: true });
  },
};

export default serviceDepartmentService;
