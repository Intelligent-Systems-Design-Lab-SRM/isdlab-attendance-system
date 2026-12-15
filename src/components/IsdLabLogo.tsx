import Image from "next/image";

type IsdLabLogoProps = {
  className?: string;
};

/**
 * ISD Lab brand logo sourced from /public/isd_logo.png.
 */
export function IsdLabLogo({ className = "w-8 h-8" }: IsdLabLogoProps) {
  return (
    <Image
      src="/isd_logo.png"
      alt="ISD Lab logo"
      width={48}
      height={48}
      className={`${className} rounded-full object-contain bg-white`}
    />
  );
}
