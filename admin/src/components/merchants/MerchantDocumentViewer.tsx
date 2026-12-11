export default function MerchantDocumentViewer({url,name}:{url?:string|null;name:string}) {
 if(!url) return <div className="empty-state">Aucun fichier sécurisé disponible pour « {name} ».</div>;
 return <section><h4>{name}</h4><a href={url} target="_blank" rel="noreferrer">Ouvrir le document</a></section>;
}