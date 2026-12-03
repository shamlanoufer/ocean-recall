import type { AppConfig } from './config.js';
import {
  hashPassword,
  signSessionToken,
  validatePassword,
  validateUsername,
  verifyPassword,
} from './security.js';
import { StoreError, type DataStore, type UserRecord } from './store.js';

export class AuthError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

export interface PublicUser {
  id: number;
  username: string;
  role: 'player' | 'admin';
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
  };
}

export class AuthService {
  constructor(
    private readonly store: DataStore,
    private readonly config: AppConfig
  ) {}

  async register(usernameRaw: unknown, passwordRaw: unknown): Promise<{ user: PublicUser; token: string }> {
    const usernameCheck = validateUsername(usernameRaw);
    if (!usernameCheck.valid || !usernameCheck.value) {
      throw new AuthError(usernameCheck.message ?? 'Invalid username.', 400, 'INVALID_USERNAME');
    }

    const passwordCheck = validatePassword(passwordRaw);
    if (!passwordCheck.valid) {
      throw new AuthError(passwordCheck.message ?? 'Invalid password.', 400, 'INVALID_PASSWORD');
    }

    const existing = this.store.findUserByUsername(usernameCheck.value);
    if (existing) {
      throw new AuthError('That explorer username is already taken.', 409, 'USERNAME_TAKEN');
    }

    // VIDEO T4.1 | Registration stores a bcrypt hash, never the plaintext password.
    const hash = await hashPassword(passwordRaw as string, this.config.bcryptCost);
    try {
      const user = this.store.createUser(usernameCheck.value, hash, 'player');
      const token = signSessionToken(
        { sub: user.id, role: user.role, tokenVersion: user.token_version },
        this.config
      );
      return { user: toPublicUser(user), token };
    } catch (err) {
      if (err instanceof StoreError && err.code === 'DUPLICATE_USERNAME') {
        throw new AuthError('That explorer username is already taken.', 409, 'USERNAME_TAKEN');
      }
      throw err;
    }
  }

  async login(usernameRaw: unknown, passwordRaw: unknown): Promise<{ user: PublicUser; token: string }> {
    const genericError = new AuthError(
      'Invalid username or password.',
      401,
      'INVALID_CREDENTIALS'
    );

    if (typeof usernameRaw !== 'string' || typeof passwordRaw !== 'string') {
      throw genericError;
    }

    const username = usernameRaw.trim();
    if (!username || !passwordRaw) {
      throw genericError;
    }

    const user = this.store.findUserByUsername(username);
    if (!user) {
      throw genericError;
    }

    // VIDEO T4.2 | Login compares the password with its stored hash before issuing a token.
    const matches = await verifyPassword(passwordRaw, user.password_hash);
    if (!matches) {
      throw genericError;
    }

    if (user.is_active !== 1) {
      throw new AuthError(
        'This explorer account has been disabled by an administrator.',
        403,
        'ACCOUNT_DISABLED'
      );
    }

    const token = signSessionToken(
      { sub: user.id, role: user.role, tokenVersion: user.token_version },
      this.config
    );

    return { user: toPublicUser(user), token };
  }

  async seedAdminIfConfigured(): Promise<void> {
    if (!this.config.adminUsername || !this.config.adminPassword) return;
    if (this.store.countAdmins() > 0) return;

    const usernameCheck = validateUsername(this.config.adminUsername);
    const passwordCheck = validatePassword(this.config.adminPassword);
    if (!usernameCheck.valid || !usernameCheck.value || !passwordCheck.valid) {
      console.warn('[AuthService] Skipping admin seed: invalid ADMIN_USERNAME or ADMIN_PASSWORD.');
      return;
    }

    const existing = this.store.findUserByUsername(usernameCheck.value);
    if (existing) return;

    const hash = await hashPassword(this.config.adminPassword, this.config.bcryptCost);
    this.store.createUser(usernameCheck.value, hash, 'admin');
    console.info(`[AuthService] Seeded initial admin user "${usernameCheck.value}".`);
  }
}
