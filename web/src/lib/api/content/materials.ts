import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiBlob, apiRequest, apiUpload } from "@/lib/api/client";

export type MaterialStatus = "DRAFT" | "PUBLISHED" | "HIDDEN";

export type MaterialTopic = { id: string; titleEn: string; titleBn: string; position: number; materialCount: number };

export type PublicMaterialTopic = { id: string; titleEn: string; titleBn: string; count: number };

export type PublicMaterial = {
  id: string;
  topicId: string | null;
  titleEn: string;
  titleBn: string;
  descriptionEn: string | null;
  descriptionBn: string | null;
  byteSize: number;
  publishedAt: string | null;
};

export type StaffMaterial = {
  id: string;
  topicId: string | null;
  titleEn: string;
  titleBn: string;
  descriptionEn: string | null;
  descriptionBn: string | null;
  hasFile: boolean;
  fileName: string | null;
  byteSize: number | null;
  status: MaterialStatus;
  position: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MaterialInput = {
  topicId: string | null;
  titleEn: string;
  titleBn: string;
  descriptionEn: string | null;
  descriptionBn: string | null;
};

export const materialKeys = {
  public: ["materials", "public"] as const,
  topics: ["materials", "public", "topics"] as const,
  list: (topic: string, q: string) => ["materials", "public", "list", topic, q] as const,
  staff: ["materials", "staff"] as const,
  staffTopics: ["materials", "staff", "topics"] as const,
  staffList: (topic: string, status: string) => ["materials", "staff", "list", topic, status] as const,
  staffOne: (id: string) => ["materials", "staff", "one", id] as const,
};

/** Topics that hold at least one published material. */
export function usePublicMaterialTopics() {
  return useQuery({
    queryKey: materialKeys.topics,
    queryFn: ({ signal }) => apiRequest<PublicMaterialTopic[]>("/api/v1/public/materials/topics", { signal }),
  });
}

export function usePublicMaterials(topic: string, q: string) {
  return useQuery({
    queryKey: materialKeys.list(topic, q),
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      if (topic) params.set("topic", topic);
      if (q.trim()) params.set("q", q.trim());
      return apiRequest<PublicMaterial[]>(`/api/v1/public/materials?${params.toString()}`, { signal });
    },
  });
}

/** The PDF of a published material as a blob: for the in-page viewer, or to save (`download`). */
export function loadPublicMaterialPdf(id: string, download: boolean): Promise<Blob> {
  return apiBlob(`/api/v1/public/materials/${id}/file${download ? "?download=1" : ""}`);
}

export function useStaffMaterialTopics() {
  return useQuery({ queryKey: materialKeys.staffTopics, queryFn: () => apiRequest<MaterialTopic[]>("/api/v1/staff/materials/topics") });
}

export function useStaffMaterials(topic: string, status: string) {
  return useQuery({
    queryKey: materialKeys.staffList(topic, status),
    queryFn: () => {
      const params = new URLSearchParams();
      if (topic) params.set("topic", topic);
      if (status) params.set("status", status);
      return apiRequest<StaffMaterial[]>(`/api/v1/staff/materials?${params.toString()}`);
    },
  });
}

export function useStaffMaterial(id: string | undefined) {
  return useQuery({
    queryKey: materialKeys.staffOne(id ?? ""),
    enabled: !!id,
    queryFn: () => apiRequest<StaffMaterial>(`/api/v1/staff/materials/${id}`),
  });
}

function useMaterialMutation<I, O>(fn: (input: I) => Promise<O>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => client.invalidateQueries({ queryKey: materialKeys.staff }).then(() => client.invalidateQueries({ queryKey: materialKeys.public })),
  });
}

export function useSaveMaterial() {
  return useMaterialMutation((input: MaterialInput & { id?: string }) => {
    const { id, ...body } = input;
    return id
      ? apiRequest<StaffMaterial>(`/api/v1/staff/materials/${id}`, { method: "PUT", body })
      : apiRequest<StaffMaterial>("/api/v1/staff/materials", { method: "POST", body });
  });
}

export function useMaterialAction() {
  return useMaterialMutation((input: { id: string; action: "publish" | "hide" }) =>
    apiRequest<StaffMaterial>(`/api/v1/staff/materials/${input.id}/${input.action}`, { method: "POST" }),
  );
}

export function useDeleteMaterial() {
  return useMaterialMutation((id: string) => apiRequest<void>(`/api/v1/staff/materials/${id}`, { method: "DELETE" }));
}

export function useMaterialFile(onProgress?: (percent: number) => void) {
  return useMaterialMutation(async (input: { id: string; file: File }) => {
    const form = new FormData();
    form.append("file", input.file);
    return apiUpload<StaffMaterial>(`/api/v1/staff/materials/${input.id}/file`, form, { method: "PUT", onProgress });
  });
}

export function useMaterialOrder() {
  return useMaterialMutation((ids: string[]) => apiRequest<StaffMaterial[]>("/api/v1/staff/materials/order", { method: "POST", body: { ids } }));
}

export function useSaveTopic() {
  return useMaterialMutation((input: { id?: string; titleEn: string; titleBn: string }) => {
    const body = { titleEn: input.titleEn, titleBn: input.titleBn };
    return input.id
      ? apiRequest<MaterialTopic>(`/api/v1/staff/materials/topics/${input.id}`, { method: "PUT", body })
      : apiRequest<MaterialTopic>("/api/v1/staff/materials/topics", { method: "POST", body });
  });
}

export function useDeleteTopic() {
  return useMaterialMutation((id: string) => apiRequest<void>(`/api/v1/staff/materials/topics/${id}`, { method: "DELETE" }));
}
