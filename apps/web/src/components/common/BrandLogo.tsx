import logoDark from '../../assets/brand/datapro-logo-dark.webp'
import logoHorizontalLight from '../../assets/brand/datapro-logo-horizontal-light.webp'
import logoLight from '../../assets/brand/datapro-logo-light.webp'
import { selectResolvedTheme, useThemeStore } from '../../stores/themeStore'

interface BrandLogoProps {
  variant?: 'stacked' | 'horizontal'
  className?: string
}

export function BrandLogo({
  variant = 'stacked',
  className = '',
}: BrandLogoProps) {
  const resolvedTheme = useThemeStore(selectResolvedTheme)

  if (variant === 'horizontal') {
    if (resolvedTheme === 'dark') {
      return (
        <div className={`inline-flex items-center gap-2.5 ${className}`}>
          <img
            src={logoDark}
            alt="DataPro"
            className="h-9 w-9 rounded-lg border border-neutral-800 bg-black object-cover"
          />
          <span className="text-base font-semibold tracking-tight text-white">
            Data<span className="text-neutral-400">Pro</span>
          </span>
        </div>
      )
    }

    return (
      <img
        src={logoHorizontalLight}
        alt="DataPro"
        className={`h-9 w-auto rounded-md object-contain ${className}`}
      />
    )
  }

  return (
    <img
      src={resolvedTheme === 'dark' ? logoDark : logoLight}
      alt="DataPro"
      className={`object-contain ${
        resolvedTheme === 'dark'
          ? 'rounded-2xl border border-neutral-800/80 bg-black'
          : 'rounded-2xl border border-neutral-200/80 bg-white'
      } ${className}`}
    />
  )
}
