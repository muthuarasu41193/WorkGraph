> Generated from GitHub `origin/main` (commit 8fcd9c9), not the local checkout.

# Page dependency trees

## /
Entry: app/(marketing)/page.tsx
Dependencies:
- components/sections/Contact.tsx
  - components/brand/SocialLinks.tsx
    - components/brand/brand-icons.tsx
  - components/ui/input.tsx
  - components/ui/label.tsx
  - components/ui/textarea.tsx
  - components/ui/checkbox.tsx
  - components/ui/select.tsx
- components/sections/Testimonials.tsx
- components/marketing/HeroSearch.tsx
  - components/product/JobCard.tsx
    - components/product/FreshnessIndicator.tsx
    - components/product/MatchScore.tsx
      - components/product/AIProvenance.tsx
    - components/product/SalaryDisplay.tsx
    - components/product/SourceAttribution.tsx
    - components/product/TrustIndicator.tsx
      - components/ui/tooltip.tsx
  - components/ui/button.tsx
  - components/ui/input.tsx (see above)
  - components/ui/text.tsx
- components/marketing/PricingTiers.tsx
  - components/marketing/SeekerPricing.tsx
    - components/marketing/BillingPeriodToggle.tsx
      - components/ui/text.tsx (see above)
    - components/marketing/PassCheckout.tsx
      - components/ui/button.tsx (see above)
      - components/ui/text.tsx (see above)
    - components/marketing/PricingFaq.tsx
      - components/ui/accordion.tsx
      - components/ui/text.tsx (see above)
    - components/marketing/RazorpayMark.tsx
    - components/ui/text.tsx (see above)
- components/product/JobCard.tsx (see above)
- components/product/MatchScore.tsx (see above)
- components/ui/text.tsx (see above)

## /admin/metrics
Entry: app/admin/metrics/page.tsx
Dependencies:
- components/admin/MetricsFunnelChart.tsx
- components/ui/table.tsx

## /admin/vault-refunds
Entry: app/admin/vault-refunds/page.tsx
Dependencies:
- components/vault/VaultAdminRefundsClient.tsx
  - components/ui/button.tsx
  - components/ui/label.tsx
  - components/ui/select.tsx
  - components/ui/textarea.tsx

## /admin/vault-reports
Entry: app/admin/vault-reports/page.tsx
Dependencies:
- components/vault/VaultAdminReportsClient.tsx
  - components/ui/button.tsx
  - components/ui/label.tsx
  - components/ui/select.tsx

## /alerts
Entry: app/(app)/alerts/page.tsx
Dependencies:
- components/alerts/AlertsPageClient.tsx
  - components/ui/button.tsx
  - components/ui/label.tsx
  - components/ui/switch.tsx
  - components/ui/text.tsx

## /applications
Entry: app/(dashboard)/applications/page.tsx
Dependencies:
- components/applications/ApplicationsTracker.tsx
  - components/applications/KanbanBoard.tsx
    - components/applications/ApplicationCard.tsx
      - components/ui/avatar.tsx
      - components/ui/card.tsx
      - components/applications/FollowUpBadge.tsx
        - components/ui/badge.tsx
    - components/applications/AddApplicationDialog.tsx
      - components/ui/button.tsx
      - components/ui/dialog.tsx
        - components/ui/button.tsx (see above)
        - components/ui/icon.tsx
      - components/ui/input.tsx
      - components/ui/label.tsx
      - components/ui/select.tsx
      - components/ui/textarea.tsx
    - components/applications/ApplicationDetailDrawer.tsx
      - components/applications/FollowUpBadge.tsx (see above)
      - components/ui/avatar.tsx (see above)
      - components/ui/button.tsx (see above)
      - components/ui/input.tsx (see above)
      - components/ui/label.tsx (see above)
      - components/ui/select.tsx (see above)
      - components/ui/sheet.tsx
        - components/ui/button.tsx (see above)
      - components/ui/textarea.tsx (see above)
    - components/design-system/EmptyState.tsx
      - components/ui/icon.tsx (see above)
    - components/ui/button.tsx (see above)
  - components/dashboard/DashboardSectionSkeleton.tsx
    - components/ui/skeleton.tsx
  - components/ui/alert.tsx
  - components/ui/button.tsx (see above)

## /company/[slug]
Entry: app/company/[slug]/page.tsx
Dependencies:
- components/brand/WorkGraphLogo.tsx
- components/ui/badge.tsx
- components/ui/button.tsx
- components/ui/card.tsx

## /create-profile
Entry: app/create-profile/page.tsx
Dependencies:
- components/auth/AuthSplitShell.tsx
  - components/a11y/SkipLink.tsx
  - components/brand/WorkGraphLogo.tsx
  - components/consent/CookiePreferencesButton.tsx
- components/ui/alert.tsx
- components/ui/button.tsx
- components/ui/card.tsx
- components/ui/input.tsx
- components/ui/label.tsx
- components/ui/tabs.tsx
- components/ui/textarea.tsx

## /design-system
Entry: app/design-system/page.tsx
Dependencies:
- components/design-system/PrimitiveGallery.tsx
  - components/ui/accordion.tsx
  - components/ui/avatar.tsx
  - components/ui/badge.tsx
  - components/ui/breadcrumb.tsx
  - components/ui/button.tsx
  - components/ui/checkbox.tsx
  - components/ui/combobox.tsx
  - components/ui/date-picker.tsx
  - components/ui/dialog.tsx
    - components/ui/button.tsx (see above)
    - components/ui/icon.tsx
  - components/ui/drawer.tsx
  - components/ui/dropdown-menu.tsx
  - components/ui/icon-button.tsx
    - components/ui/button.tsx (see above)
  - components/ui/input.tsx
  - components/ui/multi-select.tsx
    - components/ui/combobox.tsx (see above)
  - components/ui/pagination.tsx
  - components/ui/popover.tsx
  - components/ui/progress.tsx
  - components/ui/radio-group.tsx
  - components/ui/select.tsx
  - components/ui/separator.tsx
  - components/ui/sheet.tsx
    - components/ui/button.tsx (see above)
  - components/ui/skeleton.tsx
  - components/ui/slider.tsx
  - components/ui/switch.tsx
  - components/ui/table.tsx
  - components/ui/tabs.tsx
  - components/ui/textarea.tsx
  - components/ui/tooltip.tsx
- components/design-system/ProductGallery.tsx
  - components/product/JobCard.tsx
    - components/product/FreshnessIndicator.tsx
    - components/product/MatchScore.tsx
      - components/product/AIProvenance.tsx
    - components/product/SalaryDisplay.tsx
    - components/product/SourceAttribution.tsx
    - components/product/TrustIndicator.tsx
      - components/ui/tooltip.tsx (see above)
  - components/product/FreshnessIndicator.tsx (see above)
  - components/product/MatchScore.tsx (see above)
  - components/product/SalaryDisplay.tsx (see above)
  - components/product/SourceAttribution.tsx (see above)
  - components/product/TrustIndicator.tsx (see above)

## /design-system/states
Entry: app/design-system/states/page.tsx
Dependencies:
- components/design-system/StatesGallery.tsx
  - components/states/DelayedSkeleton.tsx
  - components/states/EmptyState.tsx
    - components/ui/text.tsx
  - components/states/PageSkeleton.tsx
  - components/states/SourceGapNote.tsx
    - components/ui/text.tsx (see above)
  - components/ui/button.tsx
  - components/ui/text.tsx (see above)
- components/ui/text.tsx (see above)

## /dev/components
Entry: app/dev/components/page.tsx
Dependencies:
- components/marketing/SeekerPricingGallery.tsx
  - components/marketing/BillingPeriodToggle.tsx
    - components/ui/text.tsx
  - components/marketing/PricingFaq.tsx
    - components/ui/accordion.tsx
    - components/ui/text.tsx (see above)
  - components/marketing/RazorpayMark.tsx
  - components/marketing/SeekerPricing.tsx
    - components/marketing/BillingPeriodToggle.tsx (see above)
    - components/marketing/PassCheckout.tsx
      - components/ui/button.tsx
      - components/ui/text.tsx (see above)
    - components/marketing/PricingFaq.tsx (see above)
    - components/marketing/RazorpayMark.tsx (see above)
    - components/ui/text.tsx (see above)
  - components/ui/text.tsx (see above)
- components/ui/text.tsx (see above)

## /discovery
Entry: app/discovery/page.tsx
Dependencies:


## /employer
Entry: app/employer/(workspace)/page.tsx
Dependencies:


## /employer/dashboard
Entry: app/employer/(workspace)/dashboard/page.tsx
Dependencies:
- components/employer/PulseInbox.tsx
  - components/employer/ApplicantApplicationPanel.tsx
    - components/ui/badge.tsx
    - components/ui/dialog.tsx
      - components/ui/button.tsx
      - components/ui/icon.tsx
  - components/design-system/EmptyState.tsx
    - components/ui/icon.tsx (see above)
  - components/ui/badge.tsx (see above)
  - components/ui/button.tsx (see above)
  - components/ui/card.tsx
  - components/ui/skeleton.tsx
- components/employer/VerificationBanner.tsx
  - components/ui/alert.tsx
  - components/ui/button.tsx (see above)
- components/design-system/EmptyState.tsx (see above)
- components/ui/badge.tsx (see above)
- components/ui/button.tsx (see above)
- components/ui/card.tsx (see above)
- components/ui/skeleton.tsx (see above)

## /employer/onboarding
Entry: app/employer/(public)/onboarding/page.tsx
Dependencies:
- components/auth/AuthSplitShell.tsx
  - components/a11y/SkipLink.tsx
  - components/brand/WorkGraphLogo.tsx
  - components/consent/CookiePreferencesButton.tsx
- components/ui/button.tsx
- components/ui/input.tsx
- components/ui/label.tsx
- components/ui/textarea.tsx
- components/ui/alert.tsx

## /employer/signals/[id]
Entry: app/employer/(workspace)/signals/[id]/page.tsx
Dependencies:
- components/employer/HiringSignalForm.tsx
  - components/ui/button.tsx
  - components/ui/input.tsx
  - components/ui/label.tsx
  - components/ui/textarea.tsx
  - components/ui/select.tsx
  - components/ui/alert.tsx
- components/employer/PulseInbox.tsx
  - components/employer/ApplicantApplicationPanel.tsx
    - components/ui/badge.tsx
    - components/ui/dialog.tsx
      - components/ui/button.tsx (see above)
      - components/ui/icon.tsx
  - components/design-system/EmptyState.tsx
    - components/ui/icon.tsx (see above)
  - components/ui/badge.tsx (see above)
  - components/ui/button.tsx (see above)
  - components/ui/card.tsx
  - components/ui/skeleton.tsx
- components/ui/alert.tsx (see above)
- components/ui/skeleton.tsx (see above)

## /employer/signals/new
Entry: app/employer/(workspace)/signals/new/page.tsx
Dependencies:
- components/employer/HiringSignalForm.tsx
  - components/ui/button.tsx
  - components/ui/input.tsx
  - components/ui/label.tsx
  - components/ui/textarea.tsx
  - components/ui/select.tsx
  - components/ui/alert.tsx

## /employer/signup
Entry: app/employer/(public)/signup/page.tsx
Dependencies:
- components/auth/AuthSplitShell.tsx
  - components/a11y/SkipLink.tsx
  - components/brand/WorkGraphLogo.tsx
  - components/consent/CookiePreferencesButton.tsx
- components/ui/alert.tsx
- components/ui/button.tsx
- components/ui/input.tsx
- components/ui/label.tsx

## /home
Entry: app/(dashboard)/home/page.tsx
Dependencies:
- components/dashboard/home/HomeDashboard.tsx
  - components/dashboard/home/HomeDashboardSkeleton.tsx
    - components/ui/skeleton.tsx
  - components/dashboard/home/HomeHiddenJobsFeed.tsx
    - components/ui/badge.tsx
    - components/ui/button.tsx
    - components/design-system/EmptyState.tsx
      - components/ui/icon.tsx
    - components/ui/card.tsx
    - components/ui/section.tsx
  - components/dashboard/home/HomeJobMatchesSection.tsx
    - components/ui/button.tsx (see above)
    - components/design-system/EmptyState.tsx (see above)
    - components/design-system/JobCard.tsx
      - components/design-system/JobApplyButton.tsx
      - components/product/FreshnessIndicator.tsx
      - components/product/MatchScore.tsx
        - components/product/AIProvenance.tsx
      - components/product/SalaryDisplay.tsx
      - components/product/TrustIndicator.tsx
        - components/ui/tooltip.tsx
      - components/icons/SourceBadge.tsx
        - components/icons/SourceIcon.tsx
      - components/product/AIProvenance.tsx (see above)
      - components/design-system/job-card.css
    - components/design-system/job-card.css (see above)
    - components/ui/section.tsx (see above)
  - components/dashboard/home/HomeStatCards.tsx
  - components/dashboard/home/HomeWelcomeHeader.tsx
    - components/design-system/PageHero.tsx
    - components/ui/button.tsx (see above)
- components/dashboard/home/HomeDashboardSkeleton.tsx (see above)

## /insights
Entry: app/(app)/insights/page.tsx
Dependencies:


## /interview-vault
Entry: app/interview-vault/page.tsx
Dependencies:
- components/vault/VaultMarketplace.tsx
  - components/vault/VaultExperienceCard.tsx
    - components/ui/badge.tsx
    - components/ui/card.tsx
    - components/vault/VaultEvidenceLabels.tsx
      - components/ui/dialog.tsx
        - components/ui/button.tsx
        - components/ui/icon.tsx
      - components/ui/badge.tsx (see above)
    - components/vault/VaultFreshness.tsx
  - components/vault/VaultEvidenceLabels.tsx (see above)
  - components/ui/input.tsx
  - components/ui/label.tsx
  - components/ui/select.tsx

## /interview-vault/[id]
Entry: app/interview-vault/[id]/page.tsx
Dependencies:
- components/vault/VaultExperienceDetail.tsx
  - components/vault/VaultExperienceCard.tsx
    - components/ui/badge.tsx
    - components/ui/card.tsx
    - components/vault/VaultEvidenceLabels.tsx
      - components/ui/dialog.tsx
        - components/ui/button.tsx
        - components/ui/icon.tsx
      - components/ui/badge.tsx (see above)
    - components/vault/VaultFreshness.tsx
  - components/vault/VaultEvidenceLabels.tsx (see above)
  - components/vault/VaultFreshness.tsx (see above)
  - components/vault/VaultRefundForm.tsx
    - components/ui/button.tsx (see above)
    - components/ui/label.tsx
    - components/ui/select.tsx
    - components/ui/textarea.tsx
  - components/vault/VaultReportForm.tsx
    - components/ui/button.tsx (see above)
    - components/ui/label.tsx (see above)
    - components/ui/select.tsx (see above)
    - components/ui/textarea.tsx (see above)
  - components/ui/badge.tsx (see above)
  - components/ui/button.tsx (see above)
  - components/ui/card.tsx (see above)
  - components/ui/label.tsx (see above)
  - components/ui/textarea.tsx (see above)
  - components/ui/select.tsx (see above)

## /interview-vault/dashboard
Entry: app/interview-vault/dashboard/page.tsx
Dependencies:
- components/vault/VaultDashboard.tsx
  - components/vault/VaultCompanyEmailConfirm.tsx
    - components/ui/button.tsx
    - components/ui/card.tsx
    - components/ui/input.tsx
    - components/ui/label.tsx
  - components/vault/VaultEarningsChart.tsx
  - components/ui/badge.tsx
  - components/ui/button.tsx (see above)
  - components/ui/card.tsx (see above)
  - components/vault/VaultFreshness.tsx

## /interview-vault/sell
Entry: app/interview-vault/sell/page.tsx
Dependencies:
- components/vault/VaultSellForm.tsx
  - components/vault/VaultRichEditor.tsx
    - components/ui/button.tsx
  - components/ui/button.tsx (see above)
  - components/ui/card.tsx
  - components/ui/input.tsx
  - components/ui/label.tsx
  - components/ui/select.tsx

## /jobs
Entry: app/(app)/jobs/page.tsx
Dependencies:
- components/jobs/JobFeed.tsx
  - components/product/JobCard.tsx
    - components/product/FreshnessIndicator.tsx
    - components/product/MatchScore.tsx
      - components/product/AIProvenance.tsx
    - components/product/SalaryDisplay.tsx
    - components/product/SourceAttribution.tsx
    - components/product/TrustIndicator.tsx
      - components/ui/tooltip.tsx
  - components/states/EmptyState.tsx
    - components/ui/text.tsx
  - components/ui/drawer.tsx
  - components/ui/button.tsx
  - components/ui/input.tsx
  - components/ui/text.tsx (see above)
- components/states/PullToRefresh.tsx
- components/ui/text.tsx (see above)

## /jobs/[id]
Entry: app/(app)/jobs/[id]/page.tsx
Dependencies:
- components/jobs/JobDecision.tsx
  - components/product/FreshnessIndicator.tsx
  - components/product/MatchScore.tsx
    - components/product/AIProvenance.tsx
  - components/product/SalaryDisplay.tsx
  - components/product/SourceAttribution.tsx
  - components/product/TrustIndicator.tsx
    - components/ui/tooltip.tsx
  - components/ui/button.tsx
  - components/ui/text.tsx
  - components/product/AIProvenance.tsx (see above)
  - components/jobs/JobTailoringPanel.tsx
    - components/ui/button.tsx (see above)
    - components/ui/text.tsx (see above)
    - components/product/AIProvenance.tsx (see above)
- components/ui/text.tsx (see above)

## /legal/acceptable-use
Entry: app/legal/acceptable-use/page.tsx
Dependencies:
- components/legal/LegalDocument.tsx
  - components/consent/CookiePreferencesButton.tsx

## /legal/cookies
Entry: app/legal/cookies/page.tsx
Dependencies:
- components/legal/LegalDocument.tsx
  - components/consent/CookiePreferencesButton.tsx

## /legal/dpa
Entry: app/legal/dpa/page.tsx
Dependencies:
- components/legal/LegalDocument.tsx
  - components/consent/CookiePreferencesButton.tsx

## /legal/privacy
Entry: app/legal/privacy/page.tsx
Dependencies:
- components/legal/LegalDocument.tsx
  - components/consent/CookiePreferencesButton.tsx

## /legal/terms
Entry: app/legal/terms/page.tsx
Dependencies:
- components/legal/LegalDocument.tsx
  - components/consent/CookiePreferencesButton.tsx

## /login
Entry: app/login/page.tsx
Dependencies:
- components/auth/AuthSplitShell.tsx
  - components/a11y/SkipLink.tsx
  - components/brand/WorkGraphLogo.tsx
  - components/consent/CookiePreferencesButton.tsx
- components/ui/alert.tsx
- components/ui/button.tsx
- components/ui/card.tsx
- components/ui/input.tsx
- components/ui/label.tsx

## /onboarding
Entry: app/(app)/onboarding/page.tsx
Dependencies:
- components/onboarding/OnboardingFlow.tsx
  - components/product/AIProvenance.tsx
  - components/product/JobCard.tsx
    - components/product/FreshnessIndicator.tsx
    - components/product/MatchScore.tsx
      - components/product/AIProvenance.tsx (see above)
    - components/product/SalaryDisplay.tsx
    - components/product/SourceAttribution.tsx
    - components/product/TrustIndicator.tsx
      - components/ui/tooltip.tsx
  - components/ui/button.tsx
  - components/ui/input.tsx
  - components/ui/textarea.tsx
  - components/ui/text.tsx

## /prep-pack
Entry: app/prep-pack/page.tsx
Dependencies:
- components/prep-pack/PrepPackClient.tsx
  - components/ui/alert.tsx
  - components/ui/badge.tsx
  - components/ui/button.tsx
  - components/ui/label.tsx
  - components/ui/page-container.tsx
  - components/ui/textarea.tsx

## /pricing
Entry: app/(marketing)/pricing/page.tsx
Dependencies:
- components/marketing/PricingTiers.tsx
  - components/marketing/SeekerPricing.tsx
    - components/marketing/BillingPeriodToggle.tsx
      - components/ui/text.tsx
    - components/marketing/PassCheckout.tsx
      - components/ui/button.tsx
      - components/ui/text.tsx (see above)
    - components/marketing/PricingFaq.tsx
      - components/ui/accordion.tsx
      - components/ui/text.tsx (see above)
    - components/marketing/RazorpayMark.tsx
    - components/ui/text.tsx (see above)
- components/ui/text.tsx (see above)

## /profile
Entry: app/profile/page.tsx
Dependencies:


## /reset-password
Entry: app/reset-password/page.tsx
Dependencies:
- components/auth/AuthSplitShell.tsx
  - components/a11y/SkipLink.tsx
  - components/brand/WorkGraphLogo.tsx
  - components/consent/CookiePreferencesButton.tsx
- components/ui/alert.tsx
- components/ui/button.tsx
- components/ui/input.tsx
- components/ui/label.tsx

## /signup
Entry: app/signup/page.tsx
Dependencies:
- components/auth/AuthSplitShell.tsx
  - components/a11y/SkipLink.tsx
  - components/brand/WorkGraphLogo.tsx
  - components/consent/CookiePreferencesButton.tsx
- components/ui/alert.tsx
- components/ui/button.tsx
- components/ui/input.tsx
- components/ui/label.tsx

## /sources
Entry: app/(marketing)/sources/page.tsx
Dependencies:
- components/ui/text.tsx

## /tracker
Entry: app/(app)/tracker/page.tsx
Dependencies:
- components/states/PullToRefresh.tsx
- components/tracker/TrackerBoard.tsx
  - components/states/EmptyState.tsx
    - components/ui/text.tsx
  - components/states/SwipeRow.tsx
  - components/ui/button.tsx
  - components/ui/input.tsx
  - components/ui/textarea.tsx
  - components/ui/text.tsx (see above)
  - components/applications/FollowUpBadge.tsx
    - components/ui/badge.tsx

## /trust
Entry: app/(marketing)/trust/page.tsx
Dependencies:
- components/ui/text.tsx

## /upload
Entry: app/upload/page.tsx
Dependencies:
- components/resume/ResumeUploader.tsx

## /waitlist
Entry: app/waitlist/page.tsx
Dependencies:
- app/waitlist/WaitlistClient.tsx
  - components/ui/Logo.tsx
  - components/ui/input.tsx
  - components/ui/label.tsx
- components/layout/Footer.tsx
  - components/ui/Logo.tsx (see above)
  - components/brand/SocialLinks.tsx
    - components/brand/brand-icons.tsx
  - components/consent/CookiePreferencesButton.tsx

