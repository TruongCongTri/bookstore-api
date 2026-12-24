import { ensureRoles } from './roles';

// Nothing listens on port 9: the script must refuse these before it connects.
const url = (user: string) => `postgres://${user}:secret@127.0.0.1:9/bookstore`;

describe('The roles script', () => {
  it('refuses URLs that give the app and the migrations the same role', async () => {
    await expect(
      ensureRoles({
        adminUrl: url('postgres'),
        migrationUrl: url('bookstore'),
        appUrl: url('bookstore'),
      }),
    ).rejects.toThrow(/three different roles/);
  });

  it('refuses to change the admin role itself', async () => {
    await expect(
      ensureRoles({
        adminUrl: url('postgres'),
        migrationUrl: url('postgres'),
        appUrl: url('bookstore_app'),
      }),
    ).rejects.toThrow(/three different roles/);
  });
});
