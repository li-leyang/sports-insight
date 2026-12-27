"use client";

import { Check, ExternalLink } from "lucide-react";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { type DetailsField, type DetailsState, saveProfileDetails } from "../actions";
import { MARRIOTT_ACCOUNT_URL, MARRIOTT_STATUSES, UNITED_ACCOUNT_URL, UNITED_STATUSES } from "../loyalty";

export interface ProfileFormValues {
  email?: string;
  /** In the page language, e.g. 旧金山. */
  homeCity: string;
  displayName?: string;
  phone?: string;
  unitedNumber?: string;
  unitedStatus?: string;
  marriottNumber?: string;
  marriottStatus?: string;
}

/** Name, phone and loyalty memberships, saved together. */
export function ProfileForm({ values }: { values: ProfileFormValues }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<DetailsState, FormData>(saveProfileDetails, { status: "idle" });
  const invalid = (field: DetailsField) => state.status === "invalid" && state.fields.includes(field);
  const errorText = (field: DetailsField) =>
    invalid(field) ? (
      <span role="alert" className="text-sm text-rose-400">
        {t(`profile.invalid.${field}`)}
      </span>
    ) : null;

  return (
    <form action={action} className="grid gap-6">
      <Card>
        <CardHeader title={t("profile.personal")} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t("auth.email")} className="sm:col-span-2">
            <Input value={values.email ?? ""} readOnly disabled className="opacity-70" />
          </Field>
          <div className="grid gap-2 sm:col-span-2">
            <Field label={t("profile.homeCity")}>
              <Input
                name="homeCity"
                required
                maxLength={120}
                autoComplete="address-level2"
                defaultValue={values.homeCity}
                aria-invalid={invalid("homeCity") || undefined}
                aria-describedby="home-city-hint"
              />
            </Field>
            <p id="home-city-hint" className="text-sm text-white/50">
              {t("profile.homeCityHint")}
            </p>
            {errorText("homeCity")}
            {state.status === "lookupFailed" && (
              <span role="alert" className="text-sm text-rose-400">
                {t("profile.cityLookupFailed")}
              </span>
            )}
          </div>
          <div className="grid gap-2">
            <Field label={t("profile.name")}>
              <Input
                name="displayName"
                maxLength={100}
                autoComplete="name"
                defaultValue={values.displayName}
                aria-invalid={invalid("displayName") || undefined}
              />
            </Field>
            {errorText("displayName")}
          </div>
          <div className="grid gap-2">
            <Field label={t("profile.phone")}>
              <Input
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={24}
                placeholder="+1 415 555 0123"
                defaultValue={values.phone}
                aria-invalid={invalid("phone") || undefined}
              />
            </Field>
            {errorText("phone")}
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title={t("profile.loyalty")} />
        <p className="-mt-2 mb-5 text-sm text-white/55">{t("profile.loyaltyHint")}</p>
        <div className="grid gap-6 lg:grid-cols-2">
          <LoyaltyFields
            title="United MileagePlus"
            accountUrl={UNITED_ACCOUNT_URL}
            numberName="unitedNumber"
            statusName="unitedStatus"
            number={values.unitedNumber}
            status={values.unitedStatus}
            statuses={UNITED_STATUSES.map((s) => ({ value: s, label: t(`profile.unitedStatus.${s}`) }))}
            numberPlaceholder="AB123456"
            invalid={invalid("unitedNumber")}
            error={errorText("unitedNumber")}
          />
          <LoyaltyFields
            title="Marriott Bonvoy"
            accountUrl={MARRIOTT_ACCOUNT_URL}
            numberName="marriottNumber"
            statusName="marriottStatus"
            number={values.marriottNumber}
            status={values.marriottStatus}
            statuses={MARRIOTT_STATUSES.map((s) => ({ value: s, label: t(`profile.marriottStatus.${s}`) }))}
            numberPlaceholder="123456789"
            numeric
            invalid={invalid("marriottNumber")}
            error={errorText("marriottNumber")}
          />
        </div>
      </Card>

      <div className="flex items-center gap-4">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? t("common.loading") : t("common.save")}
        </Button>
        {state.status === "saved" && (
          <span role="status" key={state.at} className="flex items-center gap-1.5 text-sm text-mint-400">
            <Check className="size-4" /> {t("profile.saved")}
          </span>
        )}
        {state.status === "error" && (
          <span role="alert" className="text-sm text-rose-400">
            {t("profile.saveError")}
          </span>
        )}
      </div>
    </form>
  );
}

function LoyaltyFields(props: {
  title: string;
  accountUrl: string;
  numberName: DetailsField;
  statusName: DetailsField;
  number?: string;
  status?: string;
  statuses: { value: string; label: string }[];
  numberPlaceholder: string;
  numeric?: boolean;
  invalid: boolean;
  error: React.ReactNode;
}) {
  const { t } = useI18n();
  return (
    <fieldset className="grid gap-4 rounded-3xl bg-white/[0.04] p-4">
      <legend className="sr-only">{props.title}</legend>
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold">{props.title}</span>
        <a
          href={props.accountUrl}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1 text-sm text-sky-400 hover:underline"
        >
          {t("profile.openAccount")} <ExternalLink className="size-3.5" />
        </a>
      </div>
      <div className="grid gap-2">
        <Field label={t("profile.memberNumber")}>
          <Input
            name={props.numberName}
            maxLength={24}
            autoCapitalize="characters"
            inputMode={props.numeric ? "numeric" : "text"}
            placeholder={props.numberPlaceholder}
            defaultValue={props.number}
            aria-invalid={props.invalid || undefined}
            className="font-mono tracking-wider"
          />
        </Field>
        {props.error}
      </div>
      <Field label={t("profile.status")}>
        <Select name={props.statusName} defaultValue={props.status ?? ""}>
          <option value="">{t("profile.noStatus")}</option>
          {props.statuses.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
      </Field>
    </fieldset>
  );
}
