import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import apiClient from "@/lib/api";

export interface LookupItem {
  id: number | string;
  name: string;
}

export interface Personnel {
  id_dec: string;
  id_hex: string;
  name: string;
  surname: string;
  nick_name?: string;
  short_name?: string;
  email?: string;
  gender?: string;
  address?: string;
  phone?: string;
  role_id: number;
  section?: number | string;
  department?: number | string;
  title?: number | string;
  auth1?: string;
  auth2?: string;
  leave_balance: number;
  route?: string;
  stop_name?: string;
  photo_url?: string | null;
  photo_data?: string | null;
  is_active: number;
  tc_no?: string;
  external_id?: number | string;
  Role?: LookupItem;
  Section?: LookupItem;
  Department?: LookupItem;
  JobTitle?: LookupItem;
  Auth1?: { name: string; surname: string };
  Auth2?: { name: string; surname: string };
}
export interface PersonnelResponse {
  data: Personnel[];
  total: number;
  page: number;
  totalPages: number;
}

// useQuery veri okuma, useMutation yaz, güncelle, sil
export const usePersonnel = (page: number = 1, limit: number = 50, search: string = "", isApprover: boolean = false) => {
  const queryClient = useQueryClient();

  const query = useQuery<PersonnelResponse>({
    queryKey: ["personnel", page, limit, search, isApprover],
    queryFn: async () => {
      const resp = await apiClient.get("/personnel", {
        params: { page, limit, search, isApprover }
      });
      return resp.data;
    },
    placeholderData: (previousData) => previousData, // Sayfa geçişlerinde ekranın boşalmasını önler
  });

  const createMutation = useMutation({
    mutationFn: async (data: Partial<Personnel> & { password?: string }) => {
      return apiClient.post("/personnel", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["personnel"] });
      queryClient.invalidateQueries({ queryKey: ["lookups"] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<Personnel> & { password?: string } }) => {
      return apiClient.put(`/personnel/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["personnel"] });
      queryClient.invalidateQueries({ queryKey: ["lookups"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiClient.delete(`/personnel/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["personnel"] });
      queryClient.invalidateQueries({ queryKey: ["lookups"] });
    },
  });

  // Onay Hiyerarşisi Mutasyonları
  const updateSectionManagerMutation = useMutation({
    mutationFn: async ({ id, manager_id }: { id: number; manager_id: string }) => {
      return apiClient.put(`/personnel/section-manager/${id}`, { manager_id });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["personnel"] });
      queryClient.invalidateQueries({ queryKey: ["lookups"] });
      queryClient.invalidateQueries({ queryKey: ["approval-audit-logs"] });
    },
  });

  const updateDepartmentSupervisorMutation = useMutation({
    mutationFn: async ({ id, supervisor_id }: { id: number; supervisor_id: string }) => {
      return apiClient.put(`/personnel/department-supervisor/${id}`, { supervisor_id });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["personnel"] });
      queryClient.invalidateQueries({ queryKey: ["lookups"] });
      queryClient.invalidateQueries({ queryKey: ["approval-audit-logs"] });
    },
  });

  const updateDepartmentUstabasiMutation = useMutation({
    mutationFn: async ({ id, ustabasi_id }: { id: number; ustabasi_id: string }) => {
      return apiClient.put(`/personnel/department-ustabasi/${id}`, { ustabasi_id });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["personnel"] });
      queryClient.invalidateQueries({ queryKey: ["lookups"] });
      queryClient.invalidateQueries({ queryKey: ["approval-audit-logs"] });
    },
  });

  const syncApprovalsMutation = useMutation({
    mutationFn: async () => {
      return apiClient.post(`/personnel/sync-approvals`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["personnel"] });
      queryClient.invalidateQueries({ queryKey: ["lookups"] });
      queryClient.invalidateQueries({ queryKey: ["approval-audit-logs"] });
    },
  });

  return {
    ...query,
    createMutation,
    updateMutation,
    deleteMutation,
    updateSectionManagerMutation,
    updateDepartmentSupervisorMutation,
    updateDepartmentUstabasiMutation,
    syncApprovalsMutation
  };
};
