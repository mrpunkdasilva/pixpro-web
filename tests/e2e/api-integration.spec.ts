import { randomUUID } from 'node:crypto';
import { readFile, readdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const enabled = process.env['PIXPRO_E2E_API'] === '1';
const adminEmail = process.env['PIXPRO_E2E_ADMIN_EMAIL'] ?? '';
const adminPassword = process.env['PIXPRO_E2E_ADMIN_PASSWORD'] ?? '';
const inbox = process.env['PIXPRO_E2E_RESET_INBOX'] ?? '';
const password = 'PixProTest123';

async function login(page: Page, email: string, secret: string): Promise<void> {
  await page.goto('/login');
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(secret);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test.describe('integração com a API PixPro', () => {
  test.skip(!enabled, 'Requer a API e um banco de desenvolvimento isolado');
  test.describe.configure({ mode: 'serial', timeout: 70_000 });

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('pixpro.lang', 'pt-BR'));
  });

  test('cadastra, entra, edita o perfil, renova a sessão e redefine a senha', async ({ page }) => {
    expect(inbox, 'Configure PIXPRO_E2E_RESET_INBOX com a caixa de entrada da API').not.toBe('');
    const email = `web-${randomUUID()}@integration.pixpro.test`;
    await page.goto('/register');
    await page.locator('#register-name').fill('Pessoa Web');
    await page.locator('#register-email').fill(email);
    await page.locator('#register-password').fill(password);
    await page.locator('#register-confirm').fill(password);
    await page.locator('#register-terms').check();
    await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
    await expect(page).toHaveURL(/\/login\?registered=true$/);

    await login(page, email, password);
    await expect(page.getByText('Olá, Pessoa Web!')).toBeVisible();
    await page.locator('#profile-name').fill('Pessoa Atualizada');
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.getByText('Olá, Pessoa Atualizada!')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Gerenciar usuários' })).toHaveCount(0);

    const sessionKey = 'pixpro.session';
    await page.evaluate((key) => {
      const saved = JSON.parse(sessionStorage.getItem(key)!);
      sessionStorage.setItem(key, JSON.stringify({ ...saved, accessToken: 'invalid-access-token' }));
    }, sessionKey);
    const refreshed = page.waitForResponse((response) => response.url().endsWith('/api/auth/refresh'));
    await page.reload();
    expect((await refreshed).status()).toBe(200);
    await expect
      .poll(() => page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)!).accessToken as string, sessionKey))
      .not.toBe('invalid-access-token');
    const refreshToken = await page.evaluate(
      (key) => JSON.parse(sessionStorage.getItem(key)!).refreshToken as string,
      sessionKey,
    );

    await page.goto('/admin');
    await expect(page).toHaveURL(/\/access-denied$/);
    await page.goto('/dashboard');
    await page.getByRole('button', { name: 'Sair', exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
    const oldSession = await page.request.post('/api/auth/refresh', { data: { refreshToken } });
    expect(oldSession.status()).toBe(401);

    await page.goto('/forgot-password');
    await page.locator('#forgot-email').fill(email);
    await page.getByRole('button', { name: 'Enviar link de redefinição' }).click();
    await expect(page.getByText('Solicitação recebida')).toBeVisible();
    const files = await readdir(inbox);
    let resetFile = '';
    let resetLink: URL | undefined;
    for (const file of files) {
      const path = join(inbox, file);
      const message = await readFile(path, 'utf8');
      if (message.startsWith(`Para: ${email}\n`)) {
        resetFile = path;
        resetLink = new URL(message.trim().split('\n').at(-1)!);
        break;
      }
    }
    expect(resetLink).toBeDefined();
    try {
      await page.goto(`${resetLink!.pathname}${resetLink!.search}`);
      const newPassword = 'NovaSenha456';
      await page.locator('#reset-password').fill(newPassword);
      await page.locator('#reset-confirm').fill(newPassword);
      await page.getByRole('button', { name: 'Redefinir senha', exact: true }).click();
      await expect(page).toHaveURL(/\/login$/);
      await login(page, email, newPassword);
      await expect(page.getByText('Olá, Pessoa Atualizada!')).toBeVisible();
    } finally {
      await unlink(resetFile);
    }
  });

  test('admin lista, cria, edita e exclui uma conta', async ({ page }) => {
    expect(adminEmail && adminPassword, 'Configure as credenciais do seed de teste').not.toBe('');
    await login(page, adminEmail, adminPassword);
    await page.getByRole('link', { name: 'Gerenciar usuários' }).click();
    await expect(page.getByRole('heading', { name: 'Gerenciar usuários' })).toBeVisible();
    await expect(page.getByText(adminEmail, { exact: false })).toBeVisible();

    const email = `admin-created-${randomUUID()}@integration.pixpro.test`;
    await page.getByRole('button', { name: 'Criar usuário', exact: true }).click();
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.locator('#admin-create-name')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#admin-create-email')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#admin-create-password')).toHaveAttribute('aria-invalid', 'true');
    await page.locator('#admin-create-name').fill('Criado pelo admin');
    await page.locator('#admin-create-email').fill(email);
    await page.locator('#admin-create-password').fill(password);
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();

    const row = page.getByRole('listitem').filter({ hasText: email });
    await expect(row).toContainText('Criado pelo admin');
    await row.getByRole('button', { name: 'Editar', exact: true }).click();
    await page.locator('#admin-edit-name').fill('Editado pelo admin');
    await page.locator('#admin-edit-status').selectOption('INACTIVE');
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(row).toContainText('Editado pelo admin');
    await expect(row).toContainText('Inativo');

    await row.getByRole('button', { name: 'Excluir', exact: true }).click();
    await page.locator('ds-alert').filter({ hasText: email }).getByRole('button', { name: 'Excluir' }).click();
    await expect(row).toHaveCount(0);
  });
});
