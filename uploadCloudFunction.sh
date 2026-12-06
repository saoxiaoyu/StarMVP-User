set -eu

if [ "$#" -lt 4 ]; then
    printf '%s\n' '用法：bash uploadCloudFunction.sh <微信开发者工具 CLI 路径> <云环境 ID> <后端项目目录> <云函数目录> [其他云函数目录 ...]' >&2
    exit 2
fi

cli=$1
env_id=$2
project=$3
shift 3

if [ ! -d "$project" ]; then
    printf '%s\n' '后端项目目录不存在' >&2
    exit 2
fi

for function_path in "$@"; do
    if [ ! -d "$function_path" ]; then
        printf '云函数目录不存在：%s\n' "$function_path" >&2
        exit 2
    fi
done

"$cli" cloud functions deploy --env "$env_id" --project "$project" --remote-npm-install --paths "$@"
