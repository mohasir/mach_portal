'use client';
import { Button, Form, Input } from 'antd';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BRAND_FOOTER_CONTACT_MAX, BRAND_TEXT_MAX } from '@repo/schemas';
import { FieldLabel } from '@/components/shared/Inputs/FieldLabel';

export function BrandingContactList() {
  const { t } = useTranslation('console');

  return (
    <div className="flex flex-col gap-2">
      <FieldLabel
        title={t('branding.footer.contact')}
        caption={t('branding.footer.contactCaption')}
      />
      <Form.List name="footerContact">
        {(fields, { add, remove, move }) => (
          <>
            {fields.map((field, index) => {
              const label = t('branding.footer.contactItem', { number: index + 1 });
              return (
                <div key={field.key} className="flex flex-col gap-1 sm:flex-row sm:gap-2">
                  <Form.Item name={field.name} className="mb-0 flex-1">
                    <Input maxLength={BRAND_TEXT_MAX} aria-label={label} placeholder={label} />
                  </Form.Item>
                  <div className="flex justify-end gap-1">
                    <Button
                      type="text"
                      shape="square"
                      aria-label={t('branding.footer.moveUp')}
                      icon={<ArrowUp size={16} />}
                      disabled={index === 0}
                      onClick={() => move(index, index - 1)}
                    />
                    <Button
                      type="text"
                      shape="square"
                      aria-label={t('branding.footer.moveDown')}
                      icon={<ArrowDown size={16} />}
                      disabled={index === fields.length - 1}
                      onClick={() => move(index, index + 1)}
                    />
                    <Button
                      type="text"
                      danger
                      shape="square"
                      aria-label={t('branding.footer.remove')}
                      icon={<Trash2 size={16} />}
                      onClick={() => remove(field.name)}
                    />
                  </div>
                </div>
              );
            })}
            {fields.length < BRAND_FOOTER_CONTACT_MAX && (
              <Button type="dashed" block icon={<Plus size={16} />} onClick={() => add('')}>
                {t('branding.footer.add')}
              </Button>
            )}
          </>
        )}
      </Form.List>
    </div>
  );
}
