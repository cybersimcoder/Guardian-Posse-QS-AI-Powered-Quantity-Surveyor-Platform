import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getGpSessionToken } from "@/lib/gp-auth";
import { useGpToken } from "@/hooks/useGpToken";

const getApiBase = () => {
  const base = import.meta.env.BASE_URL ?? "/";
  const parts = base.replace(/\/$/, "").split("/");
  parts.pop();
  return parts.join("/") || "";
};

const customFetch = async <T>(url: string, options?: RequestInit): Promise<T> => {
  const token = getGpSessionToken();
  const headers = new Headers(options?.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  
  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    const errorBody = await res.text().catch(() => null);
    throw new Error(errorBody || `HTTP ${res.status}`);
  }
  return res.json();
};

export type CrmClientSummary = {
  clientCount: number;
  contractedValue: number;
  invoicedValue: number;
  paidValue: number;
  outstandingValue: number;
  overdueInvoices: number;
  interactionCount: number;
};

export type CrmClient = {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  company?: string;
  title?: string;
  stage: string;
  cmmcPosture: "none" | "l1" | "l2" | "l3";
  omegaScore: number;
  crtaReceiptHash: string;
  dealCount: number;
  invoiceCount: number;
  contractedValue: number;
  invoicedValue: number;
  paidValue: number;
  outstandingValue: number;
  overdueInvoices: number;
  interactionCount: number;
  lastInteractionAt?: string | null;
  tags?: string[];
  notes?: string;
};

export type GetClientsResponse = {
  summary: CrmClientSummary;
  clients: CrmClient[];
};

export const useGetClients = () => {
  const token = useGpToken();
  return useQuery<GetClientsResponse>({
    queryKey: ["/api/crm/clients"],
    queryFn: () => customFetch<GetClientsResponse>(`${getApiBase()}/api/crm/clients`),
    enabled: Boolean(token),
  });
};

export type Invoice = {
  id: number;
  contactId: number;
  dealId?: number;
  invoiceNumber: string;
  description: string;
  amount: number;
  paidAmount: number;
  currency: string;
  status: "draft" | "sent" | "partially_paid" | "paid" | "overdue" | "void";
  issuedAt: string;
  dueAt?: string;
  paidAt?: string;
  notes?: string;
  crtaReceiptHash: string;
  createdAt: string;
  updatedAt: string;
};

export type GetClientDetailResponse = {
  contact: CrmClient;
  deals: any[];
  activities: any[];
  meetings: any[];
  communications: any[];
  invoices: Invoice[];
  summary: {
    contractedValue: number;
    invoicedValue: number;
    paidValue: number;
    outstandingValue: number;
    overdueInvoices: number;
    interactionCount: number;
    lastInteractionAt?: string | null;
  };
};

export const useGetClientDetail = (id: number) => {
  const token = useGpToken();
  return useQuery<GetClientDetailResponse>({
    queryKey: ["/api/crm/clients", id],
    queryFn: () => customFetch<GetClientDetailResponse>(`${getApiBase()}/api/crm/clients/${id}`),
    enabled: !!id && Boolean(token)
  });
};

export type CreateInvoiceInput = {
  contactId: number;
  dealId?: number;
  invoiceNumber?: string;
  description: string;
  amount: number;
  dueAt?: string;
  notes?: string;
};

export const useCreateInvoice = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateInvoiceInput) => 
      customFetch<Invoice>(`${getApiBase()}/api/crm/invoices`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/crm/clients", variables.contactId] });
      queryClient.invalidateQueries({ queryKey: ["/api/crm/clients"] });
    }
  });
};
