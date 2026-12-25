import Home from "@/components/home";
import { Header } from "@/components/layout/header";

const HomePage = () => {
  return (
    <>
      <Header className="font-medium text-primary-text" title="VolleyBro" />
      <Home />
    </>
  );
};

export default HomePage;
