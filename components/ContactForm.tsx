'use client';

import { useState, useRef, FormEvent } from 'react';
import { track, visitorId } from '@/lib/analytics-client';
import { Input, Textarea, Button } from '@nextui-org/react';
import { Send, CheckCircle, X } from 'lucide-react';
import Link from 'next/link';
import { useInquiryList } from '@/lib/inquiry-list';
import { useTranslations, useLocale } from 'next-intl';

interface FormState {
  name: string;
  email: string;
  message: string;
}

interface ContactFormProps {
  initialMessage?: string;
}

export default function ContactForm({ initialMessage = '' }: ContactFormProps) {
  const t = useTranslations('contact');
  const tInq = useTranslations('inquiry');
  const inquiry = useInquiryList();
  const hasParts = inquiry.items.length > 0;
  const locale = useLocale();
  const [formData, setFormData] = useState<FormState>({
    name: '',
    email: '',
    message: initialMessage,
  });

  const [submitted, setSubmitted] = useState(false);
  // Spam trap: hidden from people, often filled in by bots
  const honeypotRef = useRef<HTMLInputElement>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<{ [key: string]: string }>({});

  const handleChange = (key: string, value: string) => {
    setFormData((prev) => ({
      ...prev,
      [key]: value,
    }));
    if (errors[key]) {
      setErrors((prev) => ({
        ...prev,
        [key]: '',
      }));
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    const newErrors: { [key: string]: string } = {};

    if (!formData.name.trim()) {
      newErrors.name = t('required');
    }
    if (!formData.email.trim()) {
      newErrors.email = t('required');
    } else {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formData.email)) {
        newErrors.email = t('invalidEmail');
      }
    }
    // With parts in the inquiry list the message is optional
    if (!formData.message.trim() && !hasParts) {
      newErrors.message = t('required');
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      setIsLoading(false);
      return;
    }

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...formData,
          locale,
          website: honeypotRef.current?.value ?? '',
          parts: inquiry.items.map(({ code, name, model }) => ({ code, name, model })),
          vid: visitorId(),
        }),
      });

      if (response.ok) {
        track('inquiry', window.location.pathname);
        setSubmitted(true);
        setFormData({ name: '', email: '', message: '' });
        inquiry.clear();
        setTimeout(() => {
          setSubmitted(false);
        }, 5000);
      } else {
        const data = await response.json();
        setErrors({ form: data.error || t('error') });
      }
    } catch {
      setErrors({ form: t('error') });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div>
        {submitted && (
          <div role="status" className="mb-8 p-5 border-l-2 border-success bg-success-50 flex items-center gap-3">
            <CheckCircle size={20} className="text-success shrink-0" />
            <p className="font-semibold text-success-700">{t('success')}</p>
          </div>
        )}

        {errors.form && (
          <div role="alert" className="mb-8 p-5 border-l-2 border-danger bg-danger-50">
            <p className="text-danger-700 font-medium">{errors.form}</p>
          </div>
        )}

        {hasParts && (
          <div className="mb-8 border border-secondary/15 bg-gray-50 p-4">
            <div className="flex items-baseline justify-between gap-3 mb-3">
              <p className="font-display font-semibold uppercase text-xl tracking-tight">
                {tInq('title')} <span className="text-primary">({inquiry.items.length})</span>
              </p>
              <button type="button" onClick={inquiry.clear} className="text-xs text-secondary/50 hover:text-danger">
                {tInq('clear')}
              </button>
            </div>
            <ul className="divide-y divide-secondary/10">
              {inquiry.items.map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-2">
                  <span className="font-mono text-xs text-primary w-12 shrink-0">{item.code ?? ''}</span>
                  <Link href={`/${locale}${item.href}`} className="min-w-0 flex-1 hover:text-primary">
                    <span className="block font-medium truncate">{item.name}</span>
                    <span className="block text-xs text-secondary/50 truncate">{item.model}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => inquiry.remove(item.id)}
                    className="p-1 text-secondary/40 hover:text-danger"
                    aria-label={`${tInq('remove')}: ${item.name}`}
                  >
                    <X size={16} />
                  </button>
                </li>
              ))}
            </ul>
            <p className="text-xs text-secondary/50 mt-3">{tInq('hint')}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
            <label>
              Website
              <input ref={honeypotRef} type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
            </label>
          </div>
          <Input
            label={t('name')}
            placeholder={t('namePlaceholder')}
            value={formData.name}
            onValueChange={(value) => handleChange('name', value)}
            isInvalid={!!errors.name}
            errorMessage={errors.name}
            variant="bordered"
            radius="sm"
            size="lg"
            classNames={{
              label: 'text-sm font-medium text-secondary/70',
              input: 'text-secondary placeholder:text-gray-400',
              inputWrapper: 'border-1 border-secondary/20 shadow-none hover:!border-secondary/40 group-data-[focus=true]:!border-secondary',
            }}
          />

          <Input
            type="email"
            label={t('email')}
            placeholder={t('emailPlaceholder')}
            value={formData.email}
            onValueChange={(value) => handleChange('email', value)}
            isInvalid={!!errors.email}
            errorMessage={errors.email}
            variant="bordered"
            radius="sm"
            size="lg"
            classNames={{
              label: 'text-sm font-medium text-secondary/70',
              input: 'text-secondary placeholder:text-gray-400',
              inputWrapper: 'border-1 border-secondary/20 shadow-none hover:!border-secondary/40 group-data-[focus=true]:!border-secondary',
            }}
          />

          <Textarea
            label={t('message')}
            placeholder={hasParts ? tInq('messageOptional') : t('messagePlaceholder')}
            value={formData.message}
            onValueChange={(value) => handleChange('message', value)}
            isInvalid={!!errors.message}
            errorMessage={errors.message}
            variant="bordered"
            radius="sm"
            size="lg"
            minRows={5}
            classNames={{
              label: 'text-sm font-medium text-secondary/70',
              input: 'text-secondary placeholder:text-gray-400',
              inputWrapper: 'border-1 border-secondary/20 shadow-none hover:!border-secondary/40 group-data-[focus=true]:!border-secondary',
            }}
          />

          <Button
            type="submit"
            color="primary"
            size="lg"
            radius="sm"
            isLoading={isLoading}
            endContent={!isLoading && <Send size={18} />}
            className="font-semibold px-8"
          >
            {isLoading ? t('sending') : t('send')}
          </Button>
        </form>
    </div>
  );
}
