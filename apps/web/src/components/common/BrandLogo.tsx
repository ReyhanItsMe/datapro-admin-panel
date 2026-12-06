import logoDark from '../../assets/brand/datapro-logo-dark.webp'
import logoHorizontalDark from '../../assets/brand/datapro-logo-horizontal-dark.webp'
import logoHorizontalLight from '../../assets/brand/datapro-logo-horizontal-light.webp'
import logoLight from '../../assets/brand/datapro-logo-light.webp'
import { selectResolvedTheme, useThemeStore } from '../../stores/themeStore'

interface BrandLogoProps {
  variant?: 'stacked' | 'horizontal' | 'icon'
  className?: string
}

export function BrandLogo({
  variant = 'stacked',
  className = '',
}: BrandLogoProps) {
  const resolvedTheme = useThemeStore(selectResolvedTheme)
  const isDark = resolvedTheme === 'dark'

  if (variant === 'horizontal') {
    return (
      <img
        src={isDark ? logoHorizontalDark : logoHorizontalLight}
        alt="DataPro"
        className={`h-8 w-auto select-none object-contain ${className}`}
      />
    )
  }

  if (variant === 'icon') {
    return (
      <img
        src={isDark ? '/images/datapro-icon-dark.webp' : '/images/datapro-icon.webp'}
        alt="DataPro"
        className={`h-8 w-8 select-none object-contain ${className}`}
      />
    )
  }

  return (
    <img
      src={isDark ? logoDark : logoLight}
      alt="DataPro"
      className={`h-24 w-auto select-none object-contain ${className}`}
    />
  )
}
