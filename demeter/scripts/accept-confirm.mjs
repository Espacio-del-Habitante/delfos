/** Acepta diálogos nativos que aún use el selector de fotos. */
export function acceptAppConfirm(page) {
  page.on('dialog', (dialog) => dialog.accept());
}

/** Confirma el diálogo propio de MercApp cuando la prueba espera que la acción siga. */
export async function confirmAppDialog(page, { optional = false } = {}) {
  const dialog = page.getByRole('dialog', { name: /^(Quitar producto|Confirmar|Recuperar copia)$/ });
  if (optional) {
    const opened = await dialog.waitFor({ timeout: 1200 }).then(() => true).catch(() => false);
    if (!opened) return;
  } else {
    await dialog.waitFor();
  }
  const buttons = dialog.getByRole('button');
  const count = await buttons.count();
  for (let i = 0; i < count; i += 1) {
    const button = buttons.nth(i);
    const label = ((await button.innerText()) || '').trim();
    if (label && label !== 'Cancelar') {
      await button.click();
      await dialog.waitFor({ state: 'hidden' });
      return;
    }
  }
  throw new Error('El diálogo de confirmación no tiene botón para continuar');
}
