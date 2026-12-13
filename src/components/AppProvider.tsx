"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

export interface UserInfo {
  user_id: string;
  name: string;
  email: string;
  created_at: string;
}

export interface GroupSummary {
  group_id: string;
  group_name: string;
  description: string;
  created_by: string;
  currency: string;
  created_at: string;
  status: string;
  role: "admin" | "member";
  member_count: number;
}

export interface GroupMember {
  membership_id: string;
  user_id: string;
  role: "admin" | "member";
  joined_at: string;
  name: string;
  email: string;
}

export interface GroupCategory {
  category_id: string;
  group_id: string;
  category_name: string;
  parent_category: string | null;
  is_active: number;
}

export interface PendingInvitation {
  invitation_id: string;
  group_id: string;
  invitation_token: string;
  expires_at: string;
  group_name: string;
  description: string;
  currency: string;
  invited_by_name: string;
}

interface AppContextValue {
  user: UserInfo | null;
  authLoading: boolean;
  groups: GroupSummary[];
  pendingInvitations: PendingInvitation[];
  activeGroupId: string | null;
  activeGroup: GroupSummary | null;
  members: GroupMember[];
  categories: GroupCategory[];
  dataVersion: number;
  refreshAuth: () => Promise<UserInfo | null>;
  refreshGroups: (preferredGroupId?: string) => Promise<void>;
  refreshGroupDetails: (groupId?: string) => Promise<void>;
  selectGroup: (groupId: string) => void;
  bumpDataVersion: () => void;
  logout: () => Promise<void>;
  openAddExpense: () => void;
  openUploadBill: () => void;
  addExpenseOpen: boolean;
  setAddExpenseOpen: (open: boolean) => void;
  uploadBillOpen: boolean;
  setUploadBillOpen: (open: boolean) => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

const ACTIVE_GROUP_STORAGE_KEY = "familyspend_active_group_id";

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [pendingInvitations, setPendingInvitations] = useState<
    PendingInvitation[]
  >([]);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [categories, setCategories] = useState<GroupCategory[]>([]);
  const [dataVersion, setDataVersion] = useState(0);
  const [addExpenseOpen, setAddExpenseOpen] = useState(false);
  const [uploadBillOpen, setUploadBillOpen] = useState(false);

  const bumpDataVersion = useCallback(() => {
    setDataVersion((v) => v + 1);
  }, []);

  const refreshGroupDetails = useCallback(
    async (targetGroupId?: string) => {
      const gid = targetGroupId ?? activeGroupId;
      if (!gid) {
        setMembers([]);
        setCategories([]);
        return;
      }
      try {
        const res = await fetch(`/api/groups/${gid}`, { cache: "no-store" });
        if (!res.ok) {
          setMembers([]);
          setCategories([]);
          return;
        }
        const data = await res.json();
        setMembers(data.members ?? []);
        setCategories(data.categories ?? []);
      } catch {
        setMembers([]);
        setCategories([]);
      }
    },
    [activeGroupId]
  );

  const refreshGroups = useCallback(
    async (preferredGroupId?: string) => {
      try {
        const res = await fetch("/api/groups", { cache: "no-store" });
        if (!res.ok) {
          setGroups([]);
          setPendingInvitations([]);
          setActiveGroupId(null);
          return;
        }
        const data = await res.json();
        const list: GroupSummary[] = data.groups ?? [];
        setGroups(list);
        setPendingInvitations(data.pendingInvitations ?? []);

        const stored =
          typeof window !== "undefined"
            ? window.localStorage.getItem(ACTIVE_GROUP_STORAGE_KEY)
            : null;

        const candidate = preferredGroupId || activeGroupId || stored;
        const matched = list.find((g) => g.group_id === candidate);
        const nextId = matched ? matched.group_id : list[0]?.group_id ?? null;

        setActiveGroupId(nextId);
        if (typeof window !== "undefined") {
          if (nextId) {
            window.localStorage.setItem(ACTIVE_GROUP_STORAGE_KEY, nextId);
          } else {
            window.localStorage.removeItem(ACTIVE_GROUP_STORAGE_KEY);
          }
        }
        if (nextId) {
          await refreshGroupDetails(nextId);
        } else {
          setMembers([]);
          setCategories([]);
        }
      } catch {
        setGroups([]);
      }
    },
    [activeGroupId, refreshGroupDetails]
  );

  const refreshAuth = useCallback(async (): Promise<UserInfo | null> => {
    setAuthLoading(true);
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) {
        setUser(null);
        setGroups([]);
        setActiveGroupId(null);
        return null;
      }
      const data = await res.json();
      setUser(data.user ?? null);
      if (data.user) {
        await refreshGroups();
      }
      return data.user ?? null;
    } catch {
      setUser(null);
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, [refreshGroups]);

  useEffect(() => {
    void refreshAuth();
    // Run initial auth bootstrap once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectGroup = useCallback(
    (groupId: string) => {
      setActiveGroupId(groupId);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(ACTIVE_GROUP_STORAGE_KEY, groupId);
      }
      void refreshGroupDetails(groupId);
      bumpDataVersion();
    },
    [refreshGroupDetails, bumpDataVersion]
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setGroups([]);
    setPendingInvitations([]);
    setActiveGroupId(null);
    setMembers([]);
    setCategories([]);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(ACTIVE_GROUP_STORAGE_KEY);
    }
  }, []);

  const activeGroup =
    groups.find((g) => g.group_id === activeGroupId) ?? null;

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        groups,
        pendingInvitations,
        activeGroupId,
        activeGroup,
        members,
        categories,
        dataVersion,
        refreshAuth,
        refreshGroups,
        refreshGroupDetails,
        selectGroup,
        bumpDataVersion,
        logout,
        openAddExpense: () => setAddExpenseOpen(true),
        openUploadBill: () => setUploadBillOpen(true),
        addExpenseOpen,
        setAddExpenseOpen,
        uploadBillOpen,
        setUploadBillOpen,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
