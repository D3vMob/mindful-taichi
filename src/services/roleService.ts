import { type UserClaims, type Permission } from "~/types/auth";
import { resolveRole } from "~/lib/roles";
import { auth } from "~/lib/firebase/firebase";

export class RoleService {
  private static instance: RoleService;

  private constructor() {
    // Singleton: use getInstance().
  }

  public static getInstance(): RoleService {
    if (!RoleService.instance) {
      RoleService.instance = new RoleService();
    }
    return RoleService.instance;
  }

  async getUserClaims(forceRefresh = false): Promise<UserClaims | null> {
    try {
      const user = auth.currentUser;
      if (!user) return null;

      const tokenResult = await user.getIdTokenResult(forceRefresh);
      return {
        role: resolveRole(tokenResult.claims),
        permissions: (tokenResult.claims.permissions as Permission[]) ?? [],
      };
    } catch (error) {
      console.error("Error getting user claims:", error);
      return null;
    }
  }
}

export const roleService = RoleService.getInstance();
