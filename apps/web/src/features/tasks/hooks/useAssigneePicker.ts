import { useTranslation } from 'react-i18next';
import { useTaskAssignees } from './useTasks';

/** Options and sheet copy shared by every control that picks a task's assignee. */
export function useAssigneePicker() {
  const { t } = useTranslation('tasks');
  const { data, isLoading } = useTaskAssignees();

  return {
    isLoading,
    options: (data?.items ?? []).map((u) => ({ value: u.id, label: u.name, image: u.image })),
    labels: {
      title: t('assign.title'),
      searchPlaceholder: t('assign.userPlaceholder'),
      currentLabel: t('assign.currentLabel'),
      otherLabel: t('assign.otherLabel'),
      emptyDescription: t('assign.empty'),
      removeAriaLabel: t('assign.remove'),
    },
  };
}
