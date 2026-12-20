export function getNextTabIndex(currentIndex: number, total: number, key: string): number | null {
  if (total <= 0 || currentIndex < 0 || currentIndex >= total) {
    return null;
  }
  switch (key) {
    case 'ArrowRight':
      return (currentIndex + 1) % total;
    case 'ArrowLeft':
      return (currentIndex - 1 + total) % total;
    case 'Home':
      return 0;
    case 'End':
      return total - 1;
    default:
      return null;
  }
}

export function getNextTabId<T extends string>(
  tabs: ReadonlyArray<T>,
  currentId: T,
  key: string
): T | null {
  const currentIndex = tabs.indexOf(currentId);
  const nextIndex = getNextTabIndex(currentIndex, tabs.length, key);
  return nextIndex === null ? null : tabs[nextIndex];
}
