import dynamic from "next/dynamic";
import { type LucideProps } from "lucide-react";
import dynamicIconImports from "lucide-react/dynamicIconImports";

interface IconProps extends LucideProps {
  name: keyof typeof dynamicIconImports;
}

const Icon = ({ name, ...props }: IconProps) => {
  const LucideIcon = dynamic(dynamicIconImports[name]);

  // eslint-disable-next-line react-hooks/static-components -- the icon module depends on the `name` prop, so it must be resolved per render
  return <LucideIcon {...props} />;
};

export default Icon;
