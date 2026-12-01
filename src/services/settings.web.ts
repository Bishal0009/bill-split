/** Web preview: bill reading is not available, so there is no key to keep. */
export async function getApiKey(): Promise<string | null> {
  return null;
}

export async function setApiKey(_value: string): Promise<void> {}
