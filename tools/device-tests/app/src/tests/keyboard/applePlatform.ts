/** True on a Mac, iPhone or iPad, whose Meta key is printed Command. */
export function isApplePlatform(): boolean {
  const platform = navigator.userAgentData?.platform || navigator.platform || '';
  return /Mac|iPhone|iPad/.test(platform);
}
