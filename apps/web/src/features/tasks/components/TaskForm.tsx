'use client';
import { Button, Form, Input, Typography } from 'antd';
import { CalendarDays, Plus } from 'lucide-react';
import type { Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import type { CreateTaskInput, TaskDoc, TaskPriority } from '@repo/schemas';
import { WrapperDatePicker } from '@/components/shared/WrapperDatePicker';
import { RichTextEditorLazy } from './RichTextEditorLazy';
import { TaskAssigneeSelect } from './TaskAssigneeSelect';
import { TaskEventSelect } from './TaskEventSelect';
import { AttributeRow, TaskModalShell } from './TaskModalShell';
import { TaskPrioritySelect } from './TaskPrioritySelect';

interface TaskFormValues {
  title: string;
  description?: TaskDoc | null;
  priority: TaskPriority;
  dueDate?: Dayjs | null;
  assigneeId?: string;
  subjectId?: string;
}

interface TaskFormProps {
  onSubmit: (values: CreateTaskInput) => Promise<void> | void;
  onCancel: () => void;
  isPending: boolean;
}

export function TaskForm({ onSubmit, onCancel, isPending }: TaskFormProps) {
  const { t } = useTranslation('tasks');
  const { t: tc } = useTranslation('common');
  const [form] = Form.useForm<TaskFormValues>();
  const title = Form.useWatch('title', form);
  const subjectId = Form.useWatch('subjectId', form);
  const assigneeId = Form.useWatch('assigneeId', form);
  const dueDate = Form.useWatch('dueDate', form);

  const handleFinish = (values: TaskFormValues) => {
    return onSubmit({
      title: values.title,
      description: values.description ?? null,
      priority: values.priority,
      dueDate: values.dueDate ? values.dueDate.format('YYYY-MM-DD') : null,
      assigneeId: values.assigneeId ?? null,
      ...(values.subjectId ? { subjectType: 'event', subjectId: values.subjectId } : {}),
    });
  };

  return (
    <Form
      form={form}
      layout="horizontal"
      initialValues={{ priority: 'medium' }}
      onFinish={handleFinish}
      requiredMark={false}
    >
      <TaskModalShell
        header={
          <>
            <Typography.Text type="secondary" className="mb-5 block text-xs">
              {t('title')} / {t('create.title')}
            </Typography.Text>

            <Form.Item name="title">
              <Input
                variant="borderless"
                autoFocus
                maxLength={100}
                className="px-0 text-2xl font-bold shadow-none outline-none focus:shadow-none"
                placeholder={t('form.titlePlaceholder')}
                aria-label={t('form.title')}
              />
            </Form.Item>
          </>
        }
        main={
          <>
            <Form.Item name="description" className="mb-0">
              <RichTextEditorLazy
                onChange={() => undefined}
                bordered={false}
                minHeightClass="min-h-40"
                placeholder={t('form.descriptionPlaceholder')}
              />
            </Form.Item>
          </>
        }
        asideTitle={t('form.attributes')}
        aside={
          <>
            <AttributeRow
              label={t('form.event')}
              onClear={subjectId ? () => form.setFieldValue('subjectId', undefined) : undefined}
            >
              <Form.Item name="subjectId" noStyle>
                <TaskEventSelect />
              </Form.Item>
            </AttributeRow>

            <AttributeRow label={t('form.priority')}>
              <Form.Item name="priority" noStyle>
                <TaskPrioritySelect />
              </Form.Item>
            </AttributeRow>

            <AttributeRow
              label={t('form.assignee')}
              onClear={assigneeId ? () => form.setFieldValue('assigneeId', undefined) : undefined}
            >
              <Form.Item name="assigneeId" noStyle>
                <TaskAssigneeSelect />
              </Form.Item>
            </AttributeRow>

            <AttributeRow
              label={t('form.dueDate')}
              onClear={dueDate ? () => form.setFieldValue('dueDate', null) : undefined}
            >
              <Form.Item name="dueDate" noStyle>
                <WrapperDatePicker
                  variant="borderless"
                  size="small"
                  allowClear={false}
                  className="h-7 w-fit max-w-full rounded-[4px] bg-transparent px-2 text-sm max-sm:text-base [&_input]:field-sizing-content [&_input]:min-w-0 [&_input]:text-sm group-hover/row:bg-surface"
                  suffixIcon={null}
                  prefix={dueDate ? <CalendarDays size={14} className="text-primary" /> : null}
                  sheetTitle={t('form.dueDate')}
                  placeholder={t('form.noDueDate')}
                />
              </Form.Item>
            </AttributeRow>

            <div className="mt-auto flex justify-end gap-2 pt-6">
              <Button
                size="small"
                className="h-8"
                type="text"
                onClick={onCancel}
                disabled={isPending}
              >
                {tc('cancel')}
              </Button>
              <Button
                size="small"
                className="h-8"
                type="primary"
                htmlType="submit"
                icon={<Plus size={16} />}
                loading={isPending}
                disabled={!title?.trim()}
              >
                {t('form.create')}
              </Button>
            </div>
          </>
        }
      />
    </Form>
  );
}
