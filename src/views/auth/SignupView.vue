<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { NButton, NCard, NForm, NFormItem, NInput, NRadio, NRadioGroup, NResult } from 'naive-ui'
import { authApi } from '@/api/endpoints'
import type { BusinessType } from '@/api/types'
import { BUSINESS_TYPE_HINTS, BUSINESS_TYPE_LABELS } from '@/lib/businessTypes'
import FormErrors from '@/components/FormErrors.vue'
import TurnstileWidget from '@/components/TurnstileWidget.vue'
import { useFormErrors } from '@/composables/useFormErrors'
import { config } from '@/lib/config'
import { formatDate } from '@/lib/dates'

/**
 * Shown until GET /business-types answers (and if it fails): the API validates the key anyway.
 * Restaurants aren't offered: they sign up for mytillo resto (API decision #81).
 */
const businessTypes = ref<{ key: BusinessType; label: string }[]>(
  (Object.keys(BUSINESS_TYPE_LABELS) as BusinessType[])
    .filter((key) => key !== 'restaurant')
    .map((key) => ({ key, label: BUSINESS_TYPE_LABELS[key] })),
)
onMounted(async () => {
  try {
    businessTypes.value = (await authApi.businessTypes()).business_types.filter(
      (type) => type.signup !== false,
    )
  } catch {
    // Keep the built-in list.
  }
})

const form = reactive({
  business_name: '',
  owner_name: '',
  email: '',
  password: '',
  business_type: null as BusinessType | null,
})
const captcha = ref<string | null>(null)
const submitting = ref(false)
const done = ref<{ email: string; trialEndsAt: string } | null>(null)
const errors = useFormErrors()
const inline = ['business_name', 'business_type', 'owner_name', 'email', 'password']

async function submit(): Promise<void> {
  submitting.value = true
  errors.clear()

  try {
    const result = await authApi.signup({
      ...form,
      business_type: form.business_type ?? undefined,
      email: form.email.trim(),
      turnstile_token: captcha.value ?? undefined,
    })
    done.value = { email: form.email.trim(), trialEndsAt: result.trial_ends_at }
  } catch (e) {
    errors.handle(e)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <NCard v-if="done" size="large">
    <NResult
      status="success"
      title="Check your email"
      :description="`We sent a verification link to ${done.email}. Your 30-day free trial runs until ${formatDate(done.trialEndsAt)}.`"
    >
      <template #footer>
        <RouterLink :to="{ name: 'login' }">Back to sign in</RouterLink>
      </template>
    </NResult>
  </NCard>

  <NCard v-else title="Start your free trial" size="large">
    <FormErrors :messages="errors.unmatched(inline)" />
    <NForm @submit.prevent="submit">
      <NFormItem
        label="Business name"
        :feedback="errors.feedback('business_name')"
        :validation-status="errors.status('business_name')"
      >
        <NInput v-model:value="form.business_name" placeholder="e.g. Lanka Mart" />
      </NFormItem>
      <NFormItem
        label="Type of business"
        :feedback="errors.feedback('business_type') ?? 'Sets up the features your shop needs.'"
        :validation-status="errors.status('business_type')"
      >
        <NRadioGroup v-model:value="form.business_type" class="types" name="business_type">
          <NRadio
            v-for="type in businessTypes"
            :key="type.key"
            :value="type.key"
            class="types__option"
            :data-type="type.key"
          >
            <span class="types__label">{{ type.label }}</span>
            <span class="types__hint">{{ BUSINESS_TYPE_HINTS[type.key] }}</span>
          </NRadio>
        </NRadioGroup>
      </NFormItem>
      <p class="resto-hint" data-test="resto-hint">
        Running a restaurant or café?
        <a :href="config.restaurantsUrl">Use mytillo resto</a>, made for restaurants.
      </p>
      <NFormItem
        label="Your name"
        :feedback="errors.feedback('owner_name')"
        :validation-status="errors.status('owner_name')"
      >
        <NInput v-model:value="form.owner_name" :input-props="{ autocomplete: 'name' }" />
      </NFormItem>
      <NFormItem
        label="Email"
        :feedback="errors.feedback('email')"
        :validation-status="errors.status('email')"
      >
        <NInput
          v-model:value="form.email"
          :input-props="{ type: 'email', autocomplete: 'email' }"
        />
      </NFormItem>
      <NFormItem
        label="Password"
        :feedback="errors.feedback('password') ?? 'At least 8 characters'"
        :validation-status="errors.status('password')"
      >
        <NInput
          v-model:value="form.password"
          type="password"
          show-password-on="click"
          :input-props="{ autocomplete: 'new-password' }"
        />
      </NFormItem>
      <TurnstileWidget @token="captcha = $event" />
      <NButton
        type="primary"
        attr-type="submit"
        block
        :loading="submitting"
        :disabled="
          !form.business_name ||
          !form.business_type ||
          !form.owner_name ||
          !form.email ||
          form.password.length < 8 ||
          (!!config.turnstileSiteKey && !captcha)
        "
      >
        Create account
      </NButton>
    </NForm>
    <template #footer>
      Already have an account? <RouterLink :to="{ name: 'login' }">Sign in</RouterLink>
    </template>
  </NCard>
</template>

<style scoped>
.resto-hint {
  margin: 8px 2px 20px;
  font-size: 13px;
  color: var(--n-text-color-3, #6b7280);
}
.types {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  width: 100%;
}
.types__option {
  border: 1px solid #e0e0e6;
  border-radius: 8px;
  padding: 8px 10px;
  margin: 0;
}
.types__label {
  display: block;
  font-weight: 600;
}
.types__hint {
  display: block;
  font-size: 12px;
  color: #6b7280;
}
@media (max-width: 480px) {
  .types {
    grid-template-columns: 1fr;
  }
}
</style>
