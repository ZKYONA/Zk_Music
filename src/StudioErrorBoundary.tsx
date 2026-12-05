import {Component,type ErrorInfo,type ReactNode} from "react";
export class StudioErrorBoundary extends Component<{children:ReactNode},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 componentDidCatch(error:Error,info:ErrorInfo){console.error("ZK Studio render error",error,info.componentStack);}
 render(){
  if(!this.state.failed)return this.props.children;
  return <main className="studio-crash" role="alert"><p className="eyebrow">ZK MUSIC · RECUPERACIÓN</p><h1>El estudio encontró un error.</h1><p>Los proyectos y tomas que ya se guardaron localmente no se eliminan al recargar. Una edición reciente sin respaldo podría perderse.</p><button className="primary-button" onClick={()=>window.location.reload()}>Recargar estudio</button><p>Si el problema continúa, prueba otro navegador compatible. No borres los datos del sitio si necesitas recuperar tus proyectos.</p></main>;
 }
}
