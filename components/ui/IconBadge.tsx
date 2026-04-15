import { cn } from "@/lib/utils";

interface IconBadgeProps {
  Icon: React.ElementType;
  bgCls: string;
  colorCls: string;
  size?: "sm" | "md";
}

const SIZES = {
  sm: { wrapper: "w-[18px] h-[18px] rounded-[5px]", icon: "w-[10px] h-[10px]" },
  md: { wrapper: "w-9 h-9 rounded-[10px]", icon: "w-[18px] h-[18px]" },
};

export default function IconBadge({
  Icon,
  bgCls,
  colorCls,
  size = "sm",
}: IconBadgeProps) {
  const s = SIZES[size];
  return (
    <span
      className={cn(
        "flex items-center justify-center flex-shrink-0",
        s.wrapper,
        bgCls
      )}
    >
      <Icon className={cn(s.icon, colorCls)} />
    </span>
  );
}
