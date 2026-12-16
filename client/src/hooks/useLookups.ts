import { useQuery } from "@tanstack/react-query";
import apiClient from "@/lib/api";

export interface LookupItem {
  id: number | string;
  name: string;
  is_active?: boolean;
}

export interface LookupSection extends LookupItem {
  manager_id?: string | null;
  personnel_count?: number;
}

export interface LookupDepartment extends LookupItem {
  section_id?: number | string | null;
  ustabasi_id?: string | null;
  supervisor_id?: string | null;
  personnel_count?: number;
}

export interface Lookups {
  roles: LookupItem[];
  sections: LookupSection[];
  departments: LookupDepartment[];
  titles: LookupItem[];
}

export const useLookups = () => {
  return useQuery<Lookups>({
    queryKey: ["lookups"],
    queryFn: async () => {
      const resp = await apiClient.get("/personnel/lookups");
      return resp.data;
    },
    staleTime: 1000 * 60 * 2, // 2 dakika (personel sayıları güncel kalsın)
    gcTime: 1000 * 60 * 30,
  });
};
