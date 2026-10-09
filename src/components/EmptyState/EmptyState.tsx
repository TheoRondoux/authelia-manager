interface EmptyStateProps {
    message: string;
}

const EmptyState = ({message}: EmptyStateProps) => (
    <p className="p-4 text-gray-500">{message}</p>
);

export default EmptyState;
