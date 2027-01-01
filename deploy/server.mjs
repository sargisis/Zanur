// Где живёт сервер и как на него зайти. Ключ лежит вне проекта, в git ему нельзя.
import { homedir } from 'node:os'
import { join } from 'node:path'

export const host = 'zanur-app.austriaeast.cloudapp.azure.com'
export const ssh = ['-i', join(homedir(), '.ssh', 'zanur_key.pem'), '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=15', `zanur@${host}`]
